<script setup>
/**
 * 商品编辑（只有店主能开）
 * 单位是关键字段：它决定库存怎么算、收银时步长多大、列表怎么显示。
 * 「分装来源」让整卷和分装建立父子关系，拆卷时整卷 −1、分装 +N，不会出现负库存。
 */
import { computed, ref, watch } from 'vue'
import { Popup, Button, Switch } from '@varlet/ui'
import AppIcon from './AppIcon.vue'
import BrandLoading from './BrandLoading.vue'
import PickerField from './PickerField.vue'
import ScanSheet from './ScanSheet.vue'
import ImageCropSheet from './ImageCropSheet.vue'
import HelpTip from './HelpTip.vue'
import { ask } from '../core/ask'
import { uploadToImgHost } from '../core/imgHost'
import { state, products, categories, categoryTree, warehouses, activeStore, saveProduct, setStock, deleteProduct, tip } from '../store/app'
import { scanEnabled } from '../core/scanner'
import { UNITS } from '../core/schema'

const props = defineProps({ show: Boolean, productId: { type: String, default: '' } })
const emit = defineEmits(['update:show'])

const form = ref({
  name: '', price: '', cost: '', other: '', unit: '件', step: 1,
  cat: '', barcode: '', traceCode: '', splitFrom: '', splitPer: 2, img: '', desc: '', lowStock: 5
})

/* 首笔入库：新建商品时顺手把第一批货记到「店内」或某个「仓库」。
   不填就是 0，商品先建着、之后在仓库页入库也行。 */
const stockLoc = ref('store')     // store | warehouse
const stockWh = ref('')           // 选中的仓库 id
const stockQty = ref('')          // 数量，单位跟商品单位走
const scanOpen = ref(false)       // 条形码扫描（手机没扫码枪时用摄像头）

const unitLabel = computed(() => form.value.unit || '件')
const error = ref('')

watch(() => props.show, v => {
  if (!v) return
  error.value = ''
  const p = props.productId ? products.value.find(x => x.id === props.productId) : null
  form.value = p
    ? {
        name: p.name, price: String(p.price), cost: String(p.cost), other: String(p.other),
        unit: p.unit || '件', step: p.step || 1, cat: p.cat || '', barcode: p.barcode || '', traceCode: p.traceCode || '',
        splitFrom: p.splitFrom || '', splitPer: p.splitPer || 2, img: p.img || '', desc: p.desc || '', lowStock: p.lowStock ?? 5
      }
    : { name: '', price: '', cost: '', other: '', unit: '件', step: 1, cat: (categories.value[0] || {}).id || '', barcode: '', traceCode: '', splitFrom: '', splitPer: 2, img: '', desc: '', lowStock: 5 }
  /* 每次打开都重置首笔入库，别把上次的数带进来 */
  stockLoc.value = 'store'
  stockQty.value = ''
  stockWh.value = (warehouses.value[0] || {}).id || ''
})

const isEdit = computed(() => !!props.productId)
/* 选择器选项：单位 / 分类（一级+缩进的二级）/ 仓库 / 分装父商品 */
const unitOptions = computed(() => UNITS.map(u => ({ value: u.v, label: u.v, hint: u.n || '' })))
const catOptions = computed(() => [
  { value: '', label: '未分类', hint: '不在任何分类下' },
  ...categoryTree.value.flatMap(t => [
    { value: t.id, label: t.name, hint: '大类' },
    ...t.children.map(ch => ({ value: ch.id, label: ch.name, hint: t.name + ' 的二级', level: 1 }))
  ])
])
const whOptions = computed(() => warehouses.value.map(w => ({ value: w.id, label: w.name })))
const parentOptions = computed(() => parents.value.map(p => ({ value: p.id, label: p.name, hint: p.unit })))

const parents = computed(() => products.value.filter(p => p.id !== props.productId))

/* 换单位时把步长给个合理默认：称重按 0.01，米按 0.1 */
function onUnitChange () {
  const u = UNITS.find(x => x.v === form.value.unit)
  form.value.step = u ? u.step : 1
}

/** 图片：先选本地文件 → 打开 4:3 裁剪 → 再压缩/上传图床。
 *  图床开启时只存链接，没开就存本机 dataURL；图床失败也自动回退本机。 */
const IMG_ASPECT = 4 / 3
const kb = n => Math.round(n / 1024) + 'KB'
const cropOpen = ref(false)
const cropSrc = ref('')

function readFileAsDataUrl (file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('read-failed'))
    reader.onload = ev => resolve(ev.target.result)
    reader.readAsDataURL(file)
  })
}

async function pickImage (e) {
  const f = e.target.files && e.target.files[0]
  if (e.target) e.target.value = ''
  if (!f) return
  if (!/^image\//.test(f.type)) { tip('请选择图片文件', 'error'); return }
  try {
    cropSrc.value = await readFileAsDataUrl(f)
    cropOpen.value = true
  } catch (err) {
    tip('这张图读不出来，换一张试试', 'error')
  }
}

/* 图床慢的时候要看得见在传：图片框里直接盖一层脉冲，别只靠顶部一闪而过的提示 */
const uploadingImg = ref(false)
async function onCropConfirm (r) {
  cropOpen.value = false
  if (state.settings.imageHost) {
    uploadingImg.value = true
    try {
      form.value.img = await uploadToImgHost(r.blob)
      tip('已裁剪 ' + r.width + '×' + r.height + ' · ' + kb(r.blob.size) + '，已传图床（本机只存链接）')
      return
    } catch (err) {
      tip('图床上传失败（' + (err && err.message ? err.message : '网络') + '），先存本机', 'error')
    } finally {
      uploadingImg.value = false
    }
  }
  form.value.img = r.dataUrl
  tip('图片已裁剪到 ' + r.width + '×' + r.height + ' · ' + kb(r.blob.size))
}

/** 贴链接时做一次粗校验：只认 http/https/data，其它一律当无效，免得把路径写成一半 */
function onImgUrl (e) {
  const v = String(e.target.value || '').trim()
  if (!v) { form.value.img = ''; return }
  if (!/^(https?:\/\/|data:image\/)/i.test(v)) {
    tip('链接要以 http:// 或 https:// 开头')
    return
  }
  form.value.img = v
}

/* 一改动就把校验提示收起来，不用让用户看着一条过期报错继续填 */
watch(form, () => { error.value = '' }, { deep: true })

async function removeProduct () {
  /* 原生 confirm 在手机上会带网址，换成应用内弹层 */
  const ok = await ask({
    title: '删除这个商品？',
    message: '会同时清掉它的库存记录（各店、各仓里的这一款）。订单里的历史不受影响。',
    confirmText: '删除'
  })
  if (!ok) return
  deleteProduct(props.productId)
  emit('update:show', false)
  tip('已删除')
}

async function submit () {
  const f = form.value
  error.value = ''
  if (!f.name.trim()) { error.value = '商品名称不能空'; return }
  /* 【业务规则】-售价允许为 0（赠品/搭头），但成本高于售价时会亏本，保存前明确提醒 */
  const price = parseFloat(f.price)
  if (Number.isNaN(price) || price < 0) { error.value = '售价不能是负数；免费商品填 0 即可'; return }
  const cost = parseFloat(f.cost)
  if (Number.isNaN(cost) || cost < 0) { error.value = '成本不能是负数；没成本填 0 即可'; return }
  if (cost > price) {
    const ok = await ask({
      title: '成本高于售价',
      message: '这件商品成本 ¥' + cost.toFixed(2) + '，售价 ¥' + price.toFixed(2) + '，每卖一件会亏 ¥' + (cost - price).toFixed(2) + '。仍要保存吗？',
      confirmText: '仍然保存',
      cancelText: '返回修改'
    })
    if (!ok) return
  }
  const newId = saveProduct({
    name: f.name,
    price,
    cost,
    other: parseFloat(f.other) || 0,
    lowStock: parseFloat(f.lowStock) >= 0 ? parseFloat(f.lowStock) : 5,
    unit: f.unit,
    step: parseFloat(f.step) || 1,
    cat: f.cat,
    barcode: f.barcode,
    traceCode: f.traceCode,
    splitFrom: f.splitFrom,
    splitPer: f.splitPer,
    img: f.img,
    desc: f.desc
  }, props.productId)
  if (!newId) return
  /* 首笔入库：只有新建并且填了数量才落库存行。
     落到仓库的，店内此时还是 0，之后在仓库页「发放」到店铺。 */
  const q = parseFloat(stockQty.value)
  if (!isEdit.value && q > 0) {
    if (stockLoc.value === 'warehouse' && stockWh.value) {
      setStock(newId, 'warehouse', stockWh.value, q)
    } else {
      const st = activeStore.value
      if (st) setStock(newId, 'store', st.id, q)
    }
  }
  emit('update:show', false)
  if (isEdit.value) tip('已保存')
  else tip(q > 0 ? '已加入商品库，并记了首笔库存' : '已加入商品库')
}
</script>

<template>
  <var-popup :show="show" position="bottom" @update:show="v => emit('update:show', v)">
    <!-- 编辑页比通用弹层更高（95dvh）：字段多了以后滚动少一点 -->
    <div class="sheet pe-sheet" style="height: 95dvh; max-height: 95dvh">
      <header class="sheet-head">
        <b>{{ isEdit ? '编辑商品' : '新增商品' }}</b>
        <button class="icon-btn" aria-label="关闭" @click="emit('update:show', false)"><AppIcon name="close" :size="18" /></button>
      </header>

      <!-- 校验信息固定在顶部：表单很长时用户不用滚到底才看见报错 -->
      <div v-if="error" class="form-alert">
        <AppIcon name="alert" :size="16" />{{ error }}
      </div>

      <div class="sheet-body">
        <div class="field-label">商品图片（可选，选择后可裁剪为 4:3）</div>
        <div class="img-row">
          <div class="img-box" style="width:72px;height:54px">
            <img loading="lazy" decoding="async" v-if="form.img" :src="form.img" alt="" />
            <AppIcon v-else name="upload" :size="20" />
            <span v-if="uploadingImg" class="img-up"><BrandLoading :size="24" /><i>上传中</i></span>
          </div>
          <label class="chip" style="cursor:pointer">
            选择图片
            <input type="file" accept="image/*" style="display:none" @change="pickImage" />
          </label>
          <button v-if="form.img" class="chip" @click="form.img = ''">移除</button>
        </div>
        <!-- 图片外链：不想占本机空间就直接贴 URL（http/https 或 data:），和上传二选一 -->
        <div class="field-label label-with-tip">
          <span>图片链接（可选）</span>
          <HelpTip
            title="图片链接和上传选哪个"
            tip="两个都是给商品配一张图，选一个就行，后填的会覆盖先填的。图片链接是网上现成的图地址（长得很像网址），好处是不占手机空间；图要是打不开，卡片会自动显示成一块色块，不影响卖货。"
            example="别处平台已经有这件商品的图 → 复制图片地址贴进来就行，不用再拍照上传。"
          />
        </div>
        <input
          v-model="form.img"
          class="inp"
          placeholder="https://…/tape.jpg"
          @change="onImgUrl"
        />

        <div class="field-label">名称 * <span class="field-count">{{ (form.name || '').length }}/20</span></div>
        <input v-model="form.name" class="inp" maxlength="20" placeholder="例如 街景胶带整卷（最多 20 字）" />

        <div class="field-label">介绍（可选，最多 200 字）<span class="field-count">{{ (form.desc || '').length }}/200</span></div>
        <textarea v-model="form.desc" class="inp desc-inp" maxlength="200" rows="3" placeholder="例如 本地现烤，每日限量；写清口味、规格或使用场景"></textarea>

        <div class="grid2">
          <div>
            <div class="field-label">售价（每单位，可为 0）</div>
            <input v-model="form.price" class="inp num-input" type="number" step="0.01" placeholder="0.00" />
          </div>
          <div>
            <div class="field-label">商品成本</div>
            <input v-model="form.cost" class="inp num-input" type="number" step="0.01" placeholder="0.00" />
          </div>
        </div>

        <div class="grid2">
          <div>
            <div class="field-label">其他成本（包装/损耗）</div>
            <input v-model="form.other" class="inp num-input" type="number" step="0.01" placeholder="0.00" />
          </div>
          <div>
            <div class="field-label">单位</div>
            <PickerField v-model="form.unit" :options="unitOptions" title="选择单位" @change="onUnitChange" />
          </div>
        </div>

        <div class="grid2">
          <div>
            <div class="field-label">最小步长（kg 用 0.01）</div>
            <input v-model="form.step" class="inp num-input" type="number" step="0.01" />
          </div>
          <div>
            <div class="field-label label-with-tip">
            <span>低库存提醒</span>
            <HelpTip
              title="低库存提醒怎么用"
              tip="店里卖到只剩这么几件时，商品卡片会变红、出现「补货」小标，提醒你进货。填 0 就是不提醒。每个商品可以单独设。"
              example="设成 3：这个商品卖到只剩 3 件，商品库和收银台都会标红提醒。"
            />
          </div>
            <input v-model="form.lowStock" class="inp num-input" type="number" min="0" step="1" placeholder="5" />
          </div>
        </div>


        <div class="field-label" style="margin-top:12px">分类</div>
        <PickerField v-model="form.cat" :options="catOptions" title="选择分类" placeholder="未分类" />

        <!-- 首笔入库：新建时才有意义（编辑商品改库存请去商品页/仓库页，那里有盘点） -->
        <template v-if="!isEdit">
          <div class="field-label label-with-tip">
            <span>首笔库存（可不填）</span>
            <HelpTip
              title="首笔库存填到哪"
              tip="新建商品时顺手把手上现有的货记上，省得建完再去入库。选「进店内」就是直接能卖的；选「进仓库」是先存起来，之后要在仓库页「发放」到店里才卖得出去。不填也没关系，以后随时能入库。"
              example="新进了 20 卷胶带、直接摆在摊上卖 → 选「进店内」，数量填 20。"
            />
          </div>
          <div class="chips" style="margin-bottom:8px">
            <button class="chip" :data-on="stockLoc === 'store'" @click="stockLoc = 'store'">进店内</button>
            <button class="chip" :data-on="stockLoc === 'warehouse'" :disabled="!warehouses.length" @click="stockLoc = 'warehouse'">
              进仓库{{ warehouses.length ? '' : '（还没有仓）' }}
            </button>
          </div>
          <div v-if="stockLoc === 'warehouse'" style="margin-bottom:8px">
            <PickerField v-model="stockWh" :options="whOptions" title="选择仓库" />
          </div>
          <div class="grid2">
            <div>
              <div class="field-label">数量（{{ unitLabel }}）</div>
              <input v-model="stockQty" class="inp num-input" type="number" :step="form.step || 1" placeholder="0" />
            </div>

          </div>
        </template>

        <div class="field-label">条形码（可选）</div>
        <div class="inp-with-btn">
          <input v-model="form.barcode" class="inp" placeholder="扫码枪 / 摄像头扫码都行" />
          <button v-if="scanEnabled" class="inp-btn" aria-label="扫码填入" @click="scanOpen = true">
            <AppIcon name="scan" :size="18" />
          </button>
        </div>
        <div class="hint" style="margin-top:4px;display:flex;align-items:center;gap:6px">
          <span>有条码的话扫一下就跳到这件商品</span>
          <HelpTip
            title="条形码填了有什么用"
            tip="填了以后，首页「扫码开单」对着包装扫一下，就直接跳到这件商品，不用再翻列表找。没有条码的商品可以不填，不影响使用。"
            example="胶带包装背面那串数字 6901234567890，扫一次就进这件商品。"
          />
        </div>

        <!-- 追溯码：批次 / 来源编号，导出商品表时会带上，方便在别的平台对回来 -->
        <div class="field-label">追溯码（可选）</div>
        <input v-model="form.traceCode" class="inp" placeholder="例如 批次号 B2405 / 来源编号" />

        <div class="field-label">分装关系（整卷 → 分装）</div>
        <PickerField v-model="form.splitFrom" :options="[{ value: '', label: '不是分装商品' }, ...parentOptions]" title="选择整卷商品" placeholder="不是分装商品" />
        <div v-if="form.splitFrom" class="grid2" style="margin-top:8px">
          <div>
            <div class="field-label">每卷能拆几份</div>
            <input v-model="form.splitPer" class="inp num-input" type="number" min="2" step="1" />
          </div>
          <div class="hint" style="padding-top:22px;display:flex;align-items:center;gap:6px">
            <span>拆一次整卷就扣 1、分装加 N</span>
            <HelpTip
              title="分装是什么关系"
              tip="整卷和分装是一对：拆卷的时候，整卷自动少 1 卷，分装自动多 N 份，库存不会算乱。不是拆着卖的商品就不用填。"
              example="一卷胶带能拆 5 份：拆一次 → 整卷 10 卷变 9 卷，分装 0 份变 5 份。"
            />
          </div>
        </div>

      </div>

      <footer class="sheet-foot">
        <var-button v-if="isEdit" size="normal" @click="removeProduct">删除</var-button>
        <div style="flex:1" />
        <var-button size="normal" @click="emit('update:show', false)">取消</var-button>
        <var-button type="primary" size="normal" @click="submit">{{ isEdit ? '保存修改' : '加入商品库' }}</var-button>
      </footer>
    </div>
    <ScanSheet v-model:show="scanOpen" title="扫码填条形码" subtitle="对准商品包装上的条码"
    @scan="c => { form.barcode = c; scanOpen = false; tip('已填入条码 ' + c) }" />
</var-popup>
<ImageCropSheet v-model:show="cropOpen" :src="cropSrc" :aspect="IMG_ASPECT" @confirm="onCropConfirm" />
</template>

<style scoped>
/* 字段名 + 说明问号：问号跟在字段后面，长解释点开才看 */
.label-with-tip { display: flex; align-items: center; gap: 6px; }
.label-with-tip > span { flex: 0 0 auto; }
/* 输入框右侧内嵌扫码按钮：不占一行、不抢标题行的位置 */
.inp-with-btn { position: relative; }
.inp-with-btn .inp { padding-right: 46px; }
.inp-btn {
  position: absolute; right: 5px; top: 50%; transform: translateY(-50%);
  display: inline-flex; align-items: center; gap: 3px;
  width: 32px; height: 32px; justify-content: center; border-radius: 8px;
  border: 1px solid var(--line); background: var(--jade-soft); color: var(--jade);
  font-size: 11.5px; font-weight: 600;
}
.inp-btn:active { opacity: .75; }
.pe-sheet { height: 94dvh; max-height: 94dvh; }
/* 顶部校验条：贴着标题栏，不参与表单滚动 */
.form-alert {
  flex: 0 0 auto; display: flex; align-items: center; gap: 8px;
  margin: 0 16px 8px; padding: 10px 12px; border-radius: 10px;
  background: var(--clay-soft); color: var(--clay); font-size: 13px; font-weight: 600;
  border: 1px solid color-mix(in srgb, var(--clay) 28%, transparent);
}
.sheet { display: flex; flex-direction: column; height: 90dvh; background: hsl(var(--hsl-body)); border-radius: 18px 18px 0 0; overflow: hidden; }
.sheet-head { display: flex; align-items: center; justify-content: space-between; padding: 16px 16px 6px; }
.sheet-head b { font-size: 17px; }
.sheet-body { flex: 1; min-height: 0; overflow-y: auto; padding: 0 16px 16px; }
.sheet-foot { display: flex; gap: 10px; justify-content: flex-end; padding: 10px 16px calc(14px + env(safe-area-inset-bottom)); border-top: 1px solid var(--line); background: var(--card); }
.inp {
  width: 100%; padding: 9px 11px; border-radius: 10px; border: 1px solid var(--line);
  background: var(--card); font-size: 15px; outline: none;
}
.inp:focus { border-color: var(--jade); }
.grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
/* 表单说明块：独立成行、浅底 + 圆角，避免文字压在输入框边缘被截 */
.field-count { float: right; font-size: 10.5px; color: var(--mute); font-family: var(--mono); }
.desc-inp { min-height: 72px; padding: 8px 10px; line-height: 1.5; resize: vertical; }
.note {
  margin-top: 10px;
  padding: 9px 11px;
  border-radius: 10px;
  background: var(--paper-2);
  border: 1px solid var(--line);
  color: var(--ink2);
  font-size: 12px;
  line-height: 1.55;
}
.note b { color: var(--ink); font-weight: 600; }
.img-row { display: flex; align-items: center; gap: 10px; }
.img-box {
  position: relative; width: 54px; height: 54px; border-radius: 12px; background: var(--jade-soft); color: var(--jade);
  display: grid; place-items: center; overflow: hidden; border: 1px solid var(--line);
}
.img-box img { width: 100%; height: 100%; object-fit: cover; }
.img-up {
  position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px;
  background: rgba(255, 255, 255, .84); color: var(--jade); font-size: 9px; font-weight: 600;
}
.img-up i { font-style: normal; }
html[data-theme='dark'] .img-up { background: rgba(12, 18, 16, .8); }
</style>
