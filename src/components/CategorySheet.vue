<script setup>
/**
 * 分类管理（两级，2024-11 重做）
 * --------------------------------------------------------------------------
 * 上一版的问题：只有「建 / 改名 / 删」三件事，像一个表单而不是管理工具；
 * 摆摊的人真正需要的是三件事：
 *   1) 一眼看清结构：大类下面有哪几个小类、各自多少货；
 *   2) 建类要快：建大类、在大类下建小类，都要一步到位（不用先选再切）；
 *   3) 把散货归位：历史商品/导入的商品常是「未分类」，要能逐个指到分类里。
 *
 * 所以这版的布局是：
 *   顶部：总数 + 搜索（分类多了才出现）+ 新建入口（可展开成表单）
 *   主体：一级分类卡片（点标题展开二级），每行都有商品数与操作
 *   底部：未分类商品列表，每行一个分类选择器，选完立刻落库
 *
 * 只做两级是刻意的：摆摊的品类撑不起更深的树，层层点开反而找不到货。
 * 商品只存一个 cat（大类或二级都行），筛选时点大类会自动带上它的二级。
 */
import { computed, ref, watch } from 'vue'
import { Popup, Button } from '@varlet/ui'
import AppIcon from './AppIcon.vue'
import PickerField from './PickerField.vue'
import {
  categoryTree, products, categories, allow,
  saveCategory, deleteCategory, reorderCategory, setProductCategory, tip
} from '../store/app'

const props = defineProps({ show: Boolean })
const emit = defineEmits(['update:show'])

/* ---------- 派生数据 ---------- */
const kw = ref('')
const tree = computed(() => categoryTree.value.map(t => ({
  ...t,
  count: products.value.filter(p => p.cat === t.id).length,
  children: t.children.map(ch => ({
    ...ch,
    count: products.value.filter(p => p.cat === ch.id).length
  }))
})))
const totalCats = computed(() => categories.value.length)

/* 未分类 = cat 为空，或指向一个已经被删掉的分类 */
const usedCats = computed(() => new Set(categories.value.map(c => c.id)))
const unclassified = computed(() => products.value.filter(p => !p.cat || !usedCats.value.has(p.cat)))

const shownTree = computed(() => {
  const k = kw.value.trim()
  if (!k) return tree.value
  return tree.value
    .map(t => ({ ...t, children: t.children.filter(ch => ch.name.includes(k)) }))
    .filter(t => t.name.includes(k) || t.children.length)
})

/* ---------- 展开 / 收起（默认全展开，管理时看得全） ---------- */
const collapsed = ref({})
watch(() => props.show, v => { if (v) { collapsed.value = {}; editId.value = ''; creating.value = false } })
function toggle (id) { collapsed.value = { ...collapsed.value, [id]: !collapsed.value[id] } }

/* ---------- 新建（一级/二级共用一套表单） ---------- */
const creating = ref(false)
const form = ref({ name: '', parent: '' })
const parentOptions = computed(() => [
  { value: '', label: '作为一级分类', hint: '如 胶带、贴纸' },
  ...tree.value.map(t => ({ value: t.id, label: '挂在「' + t.name + '」下', hint: '二级分类' }))
])

function startCreate (parentId) {
  creating.value = true
  form.value = { name: '', parent: parentId || '' }
}
function commitCreate () {
  const rec = saveCategory({ name: form.value.name, parentId: form.value.parent })
  if (rec) {
    tip('已新建「' + rec.name + '」')
    form.value = { name: '', parent: '' }
    creating.value = false
  }
}

/* ---------- 改名（行内编辑，不弹窗） ---------- */
const editId = ref('')
const editName = ref('')
function startEdit (c) {
  editId.value = c.id
  editName.value = c.name
}
function commitEdit (c) {
  saveCategory({ id: c.id, name: editName.value, parentId: c.parentId || '' })
  editId.value = ''
}

function removeCat (c) {
  if (deleteCategory(c.id)) tip('已删除「' + c.name + '」')
}

/* ---------- 归置未分类商品 ---------- */
const catOptions = computed(() => [
  { value: '', label: '未分类' },
  ...tree.value.flatMap(t => [
    { value: t.id, label: t.name, hint: '大类' },
    ...t.children.map(ch => ({ value: ch.id, label: ch.name, hint: t.name + ' 的二级', level: 1 }))
  ])
])
function assign (productId, catId) {
  if (setProductCategory(productId, catId)) tip('已归到「' + (catId ? findCatName(catId) : '未分类') + '」')
}
/* ---------- 拖拽排序（指针事件，手机和电脑都能拖） ----------
   手机浏览器不支持 HTML5 的 draggable，之前那套 dragstart/drop 在手机上完全没反应。
   改成「按住六点手柄 → 手指移动 → 松手落位」，电脑鼠标走同一套逻辑。 */
const dragId = ref('')
const dropId = ref('')
const dropBefore = ref(true)

function onHandleDown (e, id) {
  if (!allow('product:write')) { tip('代理不能调整分类顺序'); return }
  e.preventDefault()
  e.stopPropagation()
  dragId.value = id
  dropId.value = ''
  window.addEventListener('pointermove', onDragMove)
  window.addEventListener('pointerup', onDragUp, { once: true })
  window.addEventListener('pointercancel', onDragUp, { once: true })
}
function onDragMove (e) {
  const el = document.elementFromPoint(e.clientX, e.clientY)
  const row = el && el.closest('[data-cat-id]')
  if (!row) { dropId.value = ''; return }
  const rect = row.getBoundingClientRect()
  /* 落点在上半部分 = 放到它前面，下半部分 = 放到它后面 */
  dropId.value = row.getAttribute('data-cat-id')
  dropBefore.value = (e.clientY - rect.top) < rect.height / 2
}
function onDragUp () {
  window.removeEventListener('pointermove', onDragMove)
  const target = dropId.value
  const moving = dragId.value
  dragId.value = ''
  dropId.value = ''
  if (!moving || !target || moving === target) return
  if (reorderCategory(moving, target, dropBefore.value) !== false) tip('已调整顺序')
}
/* 上下按钮：点一次换一位（一级、二级都能用） */
function moveUp (id, siblings, idx) {
  if (!(idx > 0)) { tip('已经在最前面了'); return }
  if (reorderCategory(id, siblings[idx - 1].id, true) !== false) tip('已调整顺序')
}
function moveDown (id, siblings, idx) {
  if (!(idx < siblings.length - 1)) { tip('已经在最后面了'); return }
  if (reorderCategory(id, siblings[idx + 1].id, false) !== false) tip('已调整顺序')
}

function findCatName (id) {
  const t = tree.value.find(x => x.id === id)
  if (t) return t.name
  const ch = tree.value.flatMap(x => x.children).find(x => x.id === id)
  return ch ? ch.name : '未分类'
}
</script>

<template>
  <var-popup :show="show" position="bottom" @update:show="v => emit('update:show', v)">
    <div class="cat-sheet">
      <header class="cat-head">
        <div>
          <b>分类管理</b>
          <div class="hint">{{ totalCats }} 个分类 · {{ products.length }} 个商品 · {{ unclassified.length }} 个未分类</div>
        </div>
        <button class="icon-btn" aria-label="关闭" @click="emit('update:show', false)">
          <AppIcon name="close" :size="18" />
        </button>
      </header>

      <div class="cat-tools">
        <div v-if="tree.length > 6" class="cat-search">
          <AppIcon name="search" :size="15" />
          <input v-model="kw" type="search" placeholder="搜分类名" />
        </div>
        <button v-if="allow('product:write')" class="chip new-chip" @click="startCreate('')">
          <AppIcon name="plus" :size="13" /> 新建分类
        </button>
      </div>

      <div class="cat-body">
        <div v-if="!allow('product:write')" class="banner">
          <AppIcon name="alert" :size="16" />代理模式只能看分类结构，改分类要店主来。
        </div>

        <!-- 新建表单：名称 + 挂在哪一级，一步到位 -->
        <div v-if="creating" class="card create-card">
          <div class="field-label">分类名</div>
          <input v-model="form.name" class="inp" placeholder="如 胶带 / 整卷" @keyup.enter="commitCreate" />
          <div class="field-label" style="margin-top:10px">放在哪一级</div>
          <PickerField v-model="form.parent" :options="parentOptions" title="选择上级" placeholder="作为一级分类" />
          <div class="create-actions">
            <var-button size="small" @click="creating = false">取消</var-button>
            <var-button type="primary" size="small" @click="commitCreate">建分类</var-button>
          </div>
        </div>

        <!-- 一级分类卡片（可拖拽排序） -->
        <div v-for="(t, ti) in shownTree" :key="t.id"
             class="card cat-card"
             :class="{ dragging: dragId === t.id, dragover: dropId === t.id }"
             :data-cat-id="t.id">
          <div class="cat-line">
            <span class="drag-handle" title="按住拖动排序" @pointerdown="onHandleDown($event, t.id)">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="6" r="1.5"/><circle cx="15" cy="6" r="1.5"/><circle cx="9" cy="12" r="1.5"/><circle cx="15" cy="12" r="1.5"/><circle cx="9" cy="18" r="1.5"/><circle cx="15" cy="18" r="1.5"/></svg>
            </span>
            <button
              v-if="t.children.length"
              class="caret"
              :class="{ closed: collapsed[t.id] }"
              :aria-label="'展开 ' + t.name"
              @click="toggle(t.id)"
            >
              <AppIcon name="down" :size="13" />
            </button>
            <span v-else class="caret ghost" />

            <template v-if="editId === t.id">
              <input v-model="editName" class="inp inline" @keyup.enter="commitEdit(t)" />
              <button class="mini" @click="commitEdit(t)">保存</button>
              <button class="mini" @click="editId = ''">取消</button>
            </template>

            <template v-else>
              <span class="cat-name">
                <b>{{ t.name }}</b>
                <span class="cat-sub">{{ t.count }} 个商品<span v-if="t.children.length"> · {{ t.children.length }} 个二级</span></span>
              </span>
              <!-- 顺序维护只留左侧拖拽手柄：原来再加「上移/下移」两个按钮，
                   字号放到特大时一行塞不下会把整排按钮挤到第二行，反而更难按 -->
              <span v-if="allow('product:write')" class="acts">
                <!-- 手机上没有鼠标拖动，上下按钮是主要排序方式；拖拽手柄仍保留给习惯的人 -->
                <button class="mini icon-only sm" aria-label="上移分类" title="上移分类"
                        :disabled="ti === 0" @click="moveUp(t.id, shownTree, ti)"><AppIcon name="up" :size="12" /></button>
                <button class="mini icon-only sm" aria-label="下移分类" title="下移分类"
                        :disabled="ti === shownTree.length - 1" @click="moveDown(t.id, shownTree, ti)"><AppIcon name="down" :size="12" /></button>
                <button class="mini icon-only" aria-label="新建二级分类" title="新建二级分类" @click="startCreate(t.id)"><AppIcon name="plus" :size="13" /></button>
                <button class="mini icon-only" aria-label="改名" title="改名" @click="startEdit(t)"><AppIcon name="edit" :size="13" /></button>
                <button class="mini icon-only danger" aria-label="删除分类" title="删除分类" @click="removeCat(t)"><AppIcon name="trash" :size="13" /></button>
              </span>
            </template>
          </div>

          <!-- 二级分类 -->
          <div v-if="t.children.length && !collapsed[t.id]" class="child-wrap">
            <div
              v-for="(ch, ci) in t.children"
              :key="ch.id"
              class="cat-line child"
              :class="{ dragging: dragId === ch.id, dragover: dropId === ch.id }"
              :data-cat-id="ch.id"
            >
              <span class="branch" />
              <span v-if="allow('product:write')" class="drag-handle small" title="按住拖动排序" @pointerdown="onHandleDown($event, ch.id)">
                <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="8" r="1.4"/><circle cx="15" cy="8" r="1.4"/><circle cx="9" cy="14" r="1.4"/><circle cx="15" cy="14" r="1.4"/></svg>
              </span>
              <template v-if="editId === ch.id">
                <input v-model="editName" class="inp inline" @keyup.enter="commitEdit(ch)" />
                <button class="mini" @click="commitEdit(ch)">保存</button>
                <button class="mini" @click="editId = ''">取消</button>
              </template>
              <template v-else>
                <span class="cat-name">
                  <b>{{ ch.name }}</b>
                  <span class="cat-sub">{{ ch.count }} 个商品</span>
                </span>
                <span v-if="allow('product:write')" class="acts">
                  <button class="mini icon-only sm" aria-label="上移二级分类" title="上移二级分类"
                          :disabled="ci === 0" @click="moveUp(ch.id, t.children, ci)"><AppIcon name="up" :size="11" /></button>
                  <button class="mini icon-only sm" aria-label="下移二级分类" title="下移二级分类"
                          :disabled="ci === t.children.length - 1" @click="moveDown(ch.id, t.children, ci)"><AppIcon name="down" :size="11" /></button>
                  <button class="mini icon-only sm" aria-label="改名" title="改名" @click="startEdit(ch)"><AppIcon name="edit" :size="12" /></button>
                  <button class="mini icon-only sm danger" aria-label="删除二级分类" title="删除二级分类" @click="removeCat(ch)"><AppIcon name="trash" :size="12" /></button>
                </span>
              </template>
            </div>
          </div>
        </div>

        <div v-if="!shownTree.length" class="empty">
          <b>{{ kw ? '没有匹配的分类' : '还没有分类' }}</b>{{ kw ? '换个词试试' : '点上面的「新建分类」建一个' }}
        </div>

        <!-- 未分类商品：逐个指到分类里 -->
        <div v-if="unclassified.length" class="sec-head" style="margin-top:18px">
          <h2>未分类商品</h2><div class="line" /><span class="hint">{{ unclassified.length }}</span>
        </div>
        <div v-if="unclassified.length" class="card">
          <div v-for="p in unclassified" :key="p.id" class="uncat-row">
            <span class="uncat-name">
              <b>{{ p.name }}</b>
              <span>单位 {{ p.unit }} · 售价 {{ p.price }}</span>
            </span>
            <div class="uncat-pick">
              <PickerField
                :model-value="p.cat || ''"
                :options="catOptions"
                title="归到哪个分类"
                placeholder="未分类"
                @change="val => assign(p.id, val)"
              />
            </div>
          </div>
        </div>

        <p class="hint" style="margin-top:14px;line-height:1.9">
          删不掉？说明那个分类下面还有商品或二级分类，先把它们挪走再删。
          点大类会自动带上它的二级一起筛选，商品挂哪一级都能被找到。
        </p>
      </div>
    </div>
  </var-popup>
</template>

<style scoped>
.cat-sheet {
  display: flex; flex-direction: column;
  /* 90dvh 是 CSS 像素，body 的 zoom 会再放大一次，所以先乘回倒数，特大字号下面板才不会被顶出屏幕 */
  height: calc(90dvh * var(--app-zoom-inv, 1));
  background: hsl(var(--hsl-body)); border-radius: 18px 18px 0 0; overflow: hidden;
  max-width: 100vw; box-sizing: border-box;
}
.cat-head { display: flex; align-items: flex-start; justify-content: space-between; padding: 16px 16px 6px; }
.cat-head b { font-size: 17px; }
.cat-tools { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; padding: 4px 16px 8px; }
.cat-search { flex: 1; display: flex; align-items: center; gap: 6px; padding: 7px 10px; border-radius: 10px; background: var(--card); border: 1px solid var(--line); }
.cat-search input { flex: 1; min-width: 60px; border: 0; outline: 0; background: transparent; font-size: 13.5px; color: var(--ink); }
.new-chip { flex: 0 0 auto; }
.cat-body { flex: 1; min-height: 0; overflow-y: auto; padding: 0 16px calc(18px + env(safe-area-inset-bottom)); }
.create-card { margin-top: 8px; }
.create-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 10px; }
.cat-card { margin-top: 10px; padding: 4px 8px 4px 6px; }
.mini:disabled { opacity: .35; pointer-events: none; }
.cat-card.dragging, .cat-line.dragging { opacity: .45; }
/* 落点上/下各显一条线，比整块虚线框更容易看准落点 */
.cat-card.dragover { box-shadow: 0 0 0 2px var(--jade-line); }
.cat-line.child.dragover { background: var(--jade-soft); }
.drag-handle {
  width: 26px; height: 36px; flex: 0 0 auto; display: grid; place-items: center;
  color: var(--mute); cursor: grab; touch-action: none;
  border-radius: 8px; background: var(--paper);
}
.drag-handle:active { background: var(--jade-soft); }
.drag-handle:active { cursor: grabbing; }
.drag-handle.small { width: 22px; height: 30px; background: transparent; }
.cat-line { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; min-height: 52px; padding: 4px 0; min-width: 0; }
/* 分类名占中间：给一个下限（92px）但允许继续压缩，
   否则窄屏上「名字 + 四个操作按钮」一挤就把整页撑出横向滚动 */
.cat-name { flex: 1 1 72px; min-width: 0; }
.cat-name b { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
/* 操作按钮成组靠右，图标化后一行放得下 */
/* 字号放到特大时整行会变窄：按钮组允许换到第二行，宁可高一点也不要撑出横向滚动 */
.acts { display: flex; align-items: center; gap: 3px; flex: 0 0 auto; flex-wrap: wrap; margin-left: auto; }
.acts .mini.icon-only { width: 30px; height: 30px; padding: 4px; }
.acts .mini.icon-only.sm { width: 28px; height: 28px; }
.acts .mini.icon-only.sm { width: 30px; height: 30px; }
.cat-line.child { min-height: 42px; padding-left: 6px; }
.caret {
  width: 24px; height: 24px; flex: 0 0 auto; display: grid; place-items: center;
  border: 0; background: transparent; color: var(--mute); cursor: pointer;
  transition: transform .15s ease;
}
.caret.closed { transform: rotate(-90deg); }
.caret.ghost { opacity: 0; }
.branch { width: 12px; height: 12px; flex: 0 0 auto; border-left: 2px solid var(--line); border-bottom: 2px solid var(--line); border-radius: 0 0 0 5px; margin-left: 9px; }
.cat-name b { font-size: 14.5px; }
.cat-sub { display: block; font-size: 11.5px; color: var(--mute); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.inp { width: 100%; padding: 9px 11px; border-radius: 10px; border: 1px solid var(--line); background: var(--card); font-size: 14px; }
.inp.inline { flex: 1; min-width: 0; padding: 6px 9px; font-size: 13.5px; }
/* 按钮放大到手指能按准：最小 32px 高，图标按钮也留足热区 */
.mini {
  flex: 0 0 auto; border: 1px solid var(--line); background: var(--paper);
  border-radius: 9px; font-size: 12.5px; padding: 8px 10px; min-height: 34px;
  color: var(--ink2); cursor: pointer; display: inline-flex; align-items: center; justify-content: center;
}
.mini:active { background: var(--jade-soft); }
.mini.danger { color: var(--clay); }
.mini.icon-only { padding: 5px; width: 32px; height: 32px; color: var(--mute); display: grid; place-items: center; }
.mini.icon-only:hover { color: var(--clay); }
.child-wrap { padding-bottom: 6px; }
.uncat-row { display: flex; align-items: center; gap: 10px; padding: 9px 0; border-bottom: 1px solid var(--line); }
.uncat-row:last-child { border-bottom: 0; }
.uncat-name { flex: 1; min-width: 0; }
.uncat-name b { display: block; font-size: 13.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.uncat-name span { font-size: 11px; color: var(--mute); }
.uncat-pick { flex: 0 0 148px; }
.field-label { font-size: 11.5px; color: var(--mute); margin-bottom: 5px; }
</style>
