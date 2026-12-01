import { createApp } from 'vue'
import PromoApp from './PromoApp.vue'
import './promo.css'

createApp(PromoApp).mount('#promo')

/* 滚动进入动画：只做一次性 reveal，不劫持滚动，手机上也不掉帧 */
const io = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (e.isIntersecting) {
      e.target.classList.add('is-in')
      io.unobserve(e.target)
    }
  }
}, { threshold: 0.16 })
document.querySelectorAll('[data-reveal]').forEach(el => io.observe(el))
