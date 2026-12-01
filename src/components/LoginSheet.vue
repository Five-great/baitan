<script setup>
/**
 * 用户层：Authing 邮箱登录 / 注册
 * --------------------------------------------------------------------------
 * 登录不是开单的前置条件：没登录、断网都能继续记账；
 * 登录后只多一层"我是谁"的身份，导出包会带上 Authing userId。
 */
import { computed, ref, watch } from 'vue'
import AppIcon from './AppIcon.vue'
import BrandMark from './BrandMark.vue'
import { ask } from '../core/ask'
import { authUser, authState, loginEmail, registerEmail, logoutAuth, setAuthDisplayName, updateAuthNickname, authNicknameOf, deleteAuthAccount } from '../core/auth'
import { state, setAuthIdentity, clearAuthIdentity, setSetting, tip } from '../store/app'

const props = defineProps({ show: Boolean })
const emit = defineEmits(['update:show'])

const mode = ref('login')       // login | register
const email = ref('')
const password = ref('')
/* 用户名 / 老板昵称：不用 Authing 的英文 username 概念，直接当本机店主身份名 */
const username = ref('')
const error = ref('')
const doneMsg = ref('')
/* 输入框防浏览器「以前输过的邮箱域名」下拉：随机 name + type=text + autocomplete=off。
   只靠 autocomplete=off 对 type=email 常常无效，换个不匹配历史记录的字段名才更彻底。 */
const fieldNs = 'stall-' + Math.random().toString(36).slice(2, 8)
const dangerOpen = ref(false)
const deletePwd = ref('')
const deleteError = ref('')

const logged = computed(() => !!(authUser.id || authUser.email))
const flowBusy = ref(false)
const busy = computed(() => authState.busy || flowBusy.value)

watch(() => props.show, v => {
  /* 关闭时立刻清掉密码输入，别把注销密码留在内存里等下次打开 */
  if (!v) { dangerOpen.value = false; deletePwd.value = ''; deleteError.value = ''; return }
  error.value = ''
  doneMsg.value = ''
  mode.value = 'login'
  email.value = ''
  password.value = ''
  /* 【昵称】-默认不自动带出本机店主名：留空代表「沿用 Authing 昵称」，
     只有用户主动填写时才把新昵称写回 Authing。 */
  username.value = ''
  dangerOpen.value = false
  deletePwd.value = ''
  deleteError.value = ''
})

function close () { emit('update:show', false) }
function switchMode (m) {
  mode.value = m
  error.value = ''
  doneMsg.value = ''
}

/**
 * 【昵称同步】-把「登录页填的昵称」和「Authing 已有昵称」对齐：
 * - 用户填了：先写本机，再调 Authing updateProfile；Authing 失败也不挡登录，只提示“只存本机”
 * - 用户留空：读 Authing 的 nickname 同步到本机；normalizeUser 把邮箱回退成 name 时不算昵称
 */
async function applyNickname (user, nick) {
  let localNick = nick
  let warning = ''
  if (nick) {
    setAuthDisplayName(nick)
    setSetting('shopName', nick)
    try {
      await updateAuthNickname(nick)
    } catch (e) {
      warning = (e && e.message) || 'Authing 昵称写入失败'
      console.warn('[auth] 昵称同步失败', e)
    }
  } else {
    localNick = authNicknameOf(user)
    if (localNick) {
      setAuthDisplayName(localNick)
      setSetting('shopName', localNick)
    }
  }
  return { nick: localNick, warning }
}

async function submit () {
  if (busy.value) return
  error.value = ''
  doneMsg.value = ''
  const mail = email.value.trim()
  if (!mail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) { error.value = '请填一个正确的邮箱地址'; return }
  if (!password.value || password.value.length < 8) { error.value = '密码至少 8 位'; return }
  const nick = username.value.trim()
  flowBusy.value = true
  try {
    if (mode.value === 'register') {
      const r = await registerEmail(mail, password.value, nick ? { nickname: nick } : {})
      if (r.needVerify) {
        /* 注册资料里已经带了昵称，Authing 侧已写入；本机也先记下，验证后再登录即可 */
        if (nick) { setAuthDisplayName(nick); setSetting('shopName', nick) }
        doneMsg.value = '注册成功，请先去邮箱点验证链接，再回来登录'
        mode.value = 'login'
        return
      }
      const synced = await applyNickname(r.user, nick)
      setAuthIdentity(synced.nick ? { ...r.user, name: synced.nick } : r.user)
      tip('注册并登录成功：' + mail
        + (synced.nick ? ' · 店主昵称「' + synced.nick + '」' : '')
        + (synced.warning ? ' · Authing 昵称同步失败，已只存本机' : ''))
      close()
      return
    }
    const u = await loginEmail(mail, password.value)
    const synced = await applyNickname(u, nick)
    setAuthIdentity(synced.nick ? { ...u, name: synced.nick } : u)
    tip('已登录：' + (u.email || mail)
      + (synced.nick ? ' · 昵称「' + synced.nick + '」' : '')
      + (synced.warning ? ' · Authing 昵称同步失败，已只存本机' : ''))
    close()
  } catch (e) {
    error.value = authState.error || (e && e.message) || '操作失败，请重试'
  } finally {
    flowBusy.value = false
  }
}

function openDanger () {
  dangerOpen.value = true
  deletePwd.value = ''
  deleteError.value = ''
}

/** 注销账号：Authing 账号永久删除，本机账本保留；必须再次确认，防止误点 */
async function confirmDelete () {
  if (busy.value) return
  deleteError.value = ''
  if (!deletePwd.value) { deleteError.value = '请输入当前账号密码'; return }
  const ok = await ask({
    title: '永久注销 Authing 账号？',
    message: '账号会被永久删除，无法恢复。本机的店铺、商品、订单不会删，注销后仍可离线开单；要清本机数据请另用「清空全部」。',
    confirmText: '永久注销',
    cancelText: '先不注销'
  })
  if (!ok) return
  try {
    await deleteAuthAccount(deletePwd.value)
    clearAuthIdentity()
    tip('Authing 账号已注销，本机账本未动')
    deletePwd.value = ''
    close()
  } catch (e) {
    deleteError.value = authState.error || (e && e.message) || '注销失败，请稍后重试'
  }
}

async function logout () {
  const ok = await ask({
    title: '退出登录？',
    message: '只退出账号这一层，本机所有店铺、商品、订单和设置一条都不会删；不登录也能继续开单。',
    confirmText: '退出账号',
    cancelText: '继续用'
  })
  if (!ok) return
  await logoutAuth()
  clearAuthIdentity()
  tip('已退出账号，本机数据未动')
  close()
}
</script>

<template>
  <var-popup :show="show" position="bottom" @update:show="v => emit('update:show', v)">
    <div class="sheet login-sheet">
      <header class="auth-head">
        <div class="auth-brand">
          <span class="brand-chip"><BrandMark :size="28" /></span>
          <div>
            <b>{{ logged ? '我的账号' : (mode === 'login' ? '登录 83摊盈助手' : '创建账号') }}</b>
            <span>{{ logged ? '账号只做身份标识，不影响本机账本' : '登录后数据包会带上你的用户 ID' }}</span>
          </div>
        </div>
        <button class="icon-btn" aria-label="关闭" @click="close"><AppIcon name="close" :size="18" /></button>
      </header>

      <div class="sheet-body">
        <!-- 已登录：只展示身份，不展示 token -->
        <template v-if="logged">
          <div class="account-box">
            <div class="avatar"><AppIcon name="user" :size="26" /></div>
            <div class="who">
              <b>{{ authUser.name || authUser.email }}</b>
              <span>{{ authUser.email }}</span>
            </div>
          </div>
          <div class="kv">
            <span>Authing 用户 ID</span>
            <b class="mono user-id">{{ authUser.id }}</b>
          </div>
          <p class="hint">这个 ID 会随导出包 / 同步包一起流转，用来区分"这包是谁的"。本机账本不受账号影响，退出也不会删数据。</p>
          <div class="acts">
            <button class="btn block ghost" @click="logout">退出登录</button>
            <button class="btn block jade" @click="close">继续开单</button>
          </div>

          <!-- 注销账号：折叠在底部，点开才要求密码，避免平时误触 -->
          <div class="danger-zone">
            <button v-if="!dangerOpen" class="danger-link" @click="openDanger">注销账号</button>
            <div v-else class="danger-box">
              <b>永久注销 Authing 账号</b>
              <p>注销后这个账号不能再用；本机数据不删。请输入当前密码确认。</p>
              <input v-model="deletePwd" class="inp" type="password" autocomplete="new-password"
                     placeholder="当前账号密码" @keyup.enter="confirmDelete" />
              <div v-if="deleteError" class="alert" style="margin-top:8px">
                <AppIcon name="alert" :size="15" />{{ deleteError }}
              </div>
              <div class="danger-acts">
                <button class="btn block ghost" :disabled="busy" @click="dangerOpen = false; deletePwd = ''">取消</button>
                <button class="btn block danger-btn" :disabled="busy || !deletePwd" @click="confirmDelete">
                  {{ busy ? '正在注销…' : '永久注销账号' }}
                </button>
              </div>
            </div>
          </div>
        </template>

        <!-- 未登录：邮箱密码 -->
        <template v-else>
          <div class="tabs">
            <button class="tab" :data-on="mode === 'login'" @click="switchMode('login')">登录</button>
            <button class="tab" :data-on="mode === 'register'" @click="switchMode('register')">注册</button>
          </div>

          <div v-if="error || authState.error" class="alert">
            <AppIcon name="alert" :size="16" />{{ error || authState.error }}
          </div>
          <div v-if="doneMsg" class="alert jade">
            <AppIcon name="check" :size="16" />{{ doneMsg }}
          </div>

          <div class="field-label">邮箱</div>
          <input v-model="email" class="inp" type="text" inputmode="email" autocomplete="off"
                 autocorrect="off" autocapitalize="off" spellcheck="false" data-lpignore="true"
                 :name="fieldNs + '-mail'" placeholder="you@example.com" />
          <div class="field-label">密码</div>
          <input v-model="password" class="inp" type="password" :autocomplete="mode === 'register' ? 'new-password' : 'current-password'" placeholder="至少 8 位" @keyup.enter="submit" />
          <div class="field-label">用户名 / 老板昵称 <span class="opt">留空 = 沿用 Authing 昵称；填写会同步回 Authing</span></div>
          <input v-model="username" class="inp" maxlength="20" autocomplete="off"
                 :name="fieldNs + '-shop'" data-lpignore="true"
                 :placeholder="state.settings.shopName ? '当前「' + state.settings.shopName + '」，留空不改' : '没填就沿用 Authing 昵称'" />

          <button class="btn block jade" style="margin-top:16px" :disabled="busy" @click="submit">
            <AppIcon v-if="busy" name="sync" :size="16" class="spin" />
            {{ busy ? '正在连接 Authing…' : (mode === 'login' ? '登录' : '注册并登录') }}
          </button>

          <p class="hint" style="margin-top:12px">
            登录只用于身份标识和数据流转，不登录也能离线开单。注册后如果要求邮箱验证，先去邮箱点链接再回来登录。
          </p>
        </template>
      </div>
    </div>
  </var-popup>
</template>

<style scoped>
.login-sheet { display: flex; flex-direction: column; height: auto; max-height: 82dvh; background: hsl(var(--hsl-body)); border-radius: 20px 20px 0 0; overflow: hidden; }
.auth-head {
  display: flex; align-items: flex-start; justify-content: space-between; gap: 10px;
  padding: 16px 16px 14px; color: #fff;
  background: linear-gradient(135deg, var(--jade), color-mix(in srgb, var(--jade) 62%, #111));
}
.auth-brand { display: flex; align-items: center; gap: 10px; min-width: 0; }
.brand-chip { width: 42px; height: 42px; flex: 0 0 auto; border-radius: 13px; display: grid; place-items: center; background: #fff; box-shadow: 0 3px 10px rgba(0,0,0,.12); }
.auth-brand b { display: block; font-size: 17px; }
.auth-brand span { display: block; margin-top: 2px; font-size: 11.5px; opacity: .82; line-height: 1.4; }
.auth-head .icon-btn { color: #fff; background: rgba(255,255,255,.14); border-color: rgba(255,255,255,.22); }
.sheet-body { flex: 1; min-height: 0; overflow-y: auto; padding: 0 16px calc(18px + env(safe-area-inset-bottom)); }
.tabs { display: flex; gap: 6px; margin-top: 4px; padding: 4px; border-radius: 12px; background: var(--card); border: 1px solid var(--line); }
.tab { flex: 1; padding: 10px; border-radius: 9px; border: 0; background: transparent; color: var(--mute); font-weight: 600; }
.tab[data-on="true"] { background: var(--jade); color: #fff; box-shadow: 0 4px 12px color-mix(in srgb, var(--jade) 28%, transparent); }
.alert { display: flex; align-items: center; gap: 8px; margin-top: 12px; padding: 10px 12px; border-radius: 10px; background: var(--clay-soft); color: var(--clay); font-size: 13px; line-height: 1.6; }
.alert.jade { background: var(--jade-soft); color: var(--jade); }
.field-label { margin-top: 14px; font-size: 12px; color: var(--mute); }
.opt { margin-left: 4px; color: var(--jade); font-size: 11px; }
.inp {
  width: 100%; margin-top: 6px; padding: 13px 14px; border-radius: 12px;
  border: 1px solid var(--line); background: var(--card); font-size: 16px; color: inherit;
  transition: border-color .18s ease, box-shadow .18s ease;
}
.inp:focus { outline: none; border-color: var(--jade); box-shadow: 0 0 0 3px color-mix(in srgb, var(--jade) 14%, transparent); }
.btn { border: 0; border-radius: 13px; padding: 13px; font-weight: 600; font-size: 15px; }
.btn.block { width: 100%; }
.btn.jade { background: var(--jade); color: #fff; }
.btn.ghost { background: var(--card); border: 1px solid var(--line); color: inherit; }
.btn:disabled { opacity: .6; }
.acts { display: grid; gap: 10px; margin-top: 16px; }
.account-box { display: flex; align-items: center; gap: 12px; padding: 14px; margin-top: 4px; border-radius: 12px; background: var(--card); border: 1px solid var(--line); }
.account-box .avatar { width: 48px; height: 48px; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: var(--jade-soft); color: var(--jade); flex: 0 0 auto; }
.who { min-width: 0; }
.who b { display: block; font-size: 15px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.who span { display: block; font-size: 12px; color: var(--mute); overflow-wrap: anywhere; }
.kv { margin-top: 14px; padding: 10px 12px; border-radius: 10px; background: var(--card); border: 1px solid var(--line); }
.kv span { display: block; font-size: 11.5px; color: var(--mute); }
.kv b { display: block; margin-top: 3px; font-size: 12px; overflow-wrap: anywhere; }
.danger-zone { margin-top: 20px; padding-top: 14px; border-top: 1px solid var(--line); }
.danger-link { width: 100%; padding: 10px; border: 0; background: transparent; color: var(--clay); font-size: 13px; }
.danger-box { padding: 13px; border-radius: 12px; border: 1px solid color-mix(in srgb, var(--clay) 32%, var(--line)); background: var(--clay-soft); }
.danger-box b { display: block; color: var(--clay); font-size: 14px; }
.danger-box p { margin: 5px 0 0; font-size: 12px; line-height: 1.65; color: var(--ink-2); }
.danger-acts { display: grid; gap: 8px; margin-top: 10px; }
.danger-btn { background: var(--clay); color: #fff; }
.spin { animation: rot 1s linear infinite; }
@keyframes rot { to { transform: rotate(360deg); } }
</style>
