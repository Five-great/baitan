<script setup>
/**
 * 商品缩略图：优先用用户上传的图片，没有就按品类画一个内联 SVG。
 * 单文件交付不能依赖外部图床，所以默认图案是画出来的，保证离线也不裂图。
 */
import { nextTick, onMounted, ref, watch } from 'vue'

const props = defineProps({
  product: { type: Object, required: true },
  /* size 是宽度；高度按 4:3 算，保证所有商品缩略图同一个比例 */
  size: { type: Number, default: 44 },
  ratio: { type: Number, default: 4 / 3 }
})

/* 外链图片可能 404 / 防盗链 / 断网，加载失败就退回内联图案，别在列表里留一片破图 */
const broken = ref(false)
/* 图片还没加载完时先显示内联图案，避免列表里出现一片白框；
   加载成功再淡入，lazy 让离屏商品不抢带宽。 */
const loaded = ref(false)
const imgEl = ref(null)
function syncLoaded () {
  // 缓存/内联 data URL 可能在事件绑定前就 complete，补一次判断防止一直停在占位图
  if (imgEl.value && imgEl.value.complete && imgEl.value.naturalWidth > 0) loaded.value = true
}
watch(() => props.product.img, () => {
  broken.value = false
  loaded.value = false
  nextTick(syncLoaded)
})
onMounted(() => nextTick(syncLoaded))

const MOTIF = {
  tape: '<rect x="3" y="8" width="18" height="8" rx="1.5"/><path d="M7 8v8M17 8v8M10 12h4"/>',
  sticker: '<circle cx="12" cy="12" r="6.5"/><path d="m12 8.6 1.4 2.9 3.1.4-2.3 2.2.6 3.1-2.8-1.5-2.8 1.5.6-3.1L7.5 11.9l3.1-.4z"/>',
  card: '<rect x="4" y="6" width="16" height="12" rx="1.5"/><path d="M4 10h16M8 14h6"/>',
  dayf: '<rect x="4" y="5" width="16" height="15" rx="1.5"/><path d="M4 9h16M8 5V3M16 5V3"/><path d="M8 13h3M13 13h3M8 17h3"/>',
  note: '<rect x="5" y="4" width="14" height="16" rx="1.5"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  shaped: '<path d="m12 4 2.6 5.6 6 .7-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6L3.4 10.3l6-.7z"/>',
  magnet: '<circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="2.6"/>',
  book: '<path d="M5 5h9a2 2 0 0 1 2 2v12H7a2 2 0 0 1-2-2z"/><path d="M16 7h3v12H9"/>',
  page: '<rect x="5" y="4" width="14" height="16" rx="1"/><path d="M8 8h8M8 12h8M8 16h5"/>'
}
</script>

<template>
  <div class="thumb" :style="{ width: size + 'px', height: Math.round(size / ratio) + 'px' }">
    <span class="ph" :class="{ 'is-hide': loaded && !broken }">
      <svg
        :width="Math.round(size * 0.5)"
        :height="Math.round(size * 0.5)"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.5"
        stroke-linecap="round"
        stroke-linejoin="round"
        v-html="MOTIF[product.motif] || MOTIF.tape"
      />
    </span>
    <img
      v-if="product.img && !broken"
      ref="imgEl"
      :src="product.img"
      :alt="product.name"
      loading="lazy"
      decoding="async"
      draggable="false"
      :class="{ loaded }"
      @load="loaded = true"
      @error="broken = true"
    />
  </div>
</template>


<style scoped>
.thumb { position: relative; }
.ph {
  position: absolute; inset: 0; display: grid; place-items: center;
  transition: opacity .18s ease;
}
.ph.is-hide { opacity: 0; }
.thumb img {
  position: absolute; inset: 0; width: 100%; height: 100%;
  object-fit: cover; opacity: 0;
  transition: opacity .18s ease;
}
.thumb img.loaded { opacity: 1; }
</style>
