import "./modulepreload-polyfill-DaKOjhqt.js";
import { r as ref, w as watch, o as onMounted, p as onBeforeUnmount, b as openBlock, c as createElementBlock, d as createBaseVNode, q as createVNode, f as createTextVNode, t as toDisplayString, h as normalizeClass, j as createStaticVNode, n as normalizeStyle, F as Fragment, e as renderList, i as createCommentVNode, g as withModifiers, s as withDirectives, v as vModelText, x as createBlock, y as nextTick, l as computed, m as createApp } from "./runtime-dom.esm-bundler-BlL2RBib.js";
import { _ as _export_sfc, I as IMP_COLS, a as _sfc_main$1, B as BrandMark, b as ImageCropSheet, r as readTableFile, d as detectMap, t as templateCSV, i as isBulkImageRef, S as STYLE, c as buildXlsx, g as getBulkImage, e as deleteBulkImages, p as parseCSV, u as uploadToImgHost, f as putBulkImage, h as buildRows, s as stdin_default } from "./bulkImages-CoR0_ND0.js";
const _hoisted_1 = { class: "bulk-page" };
const _hoisted_2 = { class: "bulk-top" };
const _hoisted_3 = {
  class: "back-link",
  href: "./",
  "aria-label": "返回账本"
};
const _hoisted_4 = { class: "top-title" };
const _hoisted_5 = { class: "bulk-main" };
const _hoisted_6 = { class: "hero-card" };
const _hoisted_7 = { class: "hero-copy" };
const _hoisted_8 = { class: "hero-actions" };
const _hoisted_9 = { class: "btn file-btn" };
const _hoisted_10 = { class: "hero-side" };
const _hoisted_11 = { class: "stat" };
const _hoisted_12 = { class: "stat" };
const _hoisted_13 = { class: "privacy" };
const _hoisted_14 = { class: "work-card" };
const _hoisted_15 = { class: "work-head" };
const _hoisted_16 = { class: "work-title" };
const _hoisted_17 = { class: "work-actions" };
const _hoisted_18 = ["disabled"];
const _hoisted_19 = ["disabled"];
const _hoisted_20 = { class: "grid-hint" };
const _hoisted_21 = {
  key: 0,
  class: "bad-hint"
};
const _hoisted_22 = {
  key: 1,
  class: "ok-hint"
};
const _hoisted_23 = { key: 0 };
const _hoisted_24 = ["title", "onPointerdown", "onDblclick"];
const _hoisted_25 = { class: "name-line" };
const _hoisted_26 = { class: "rowno" };
const _hoisted_27 = ["onUpdate:modelValue", "placeholder"];
const _hoisted_28 = ["onClick"];
const _hoisted_29 = {
  key: 0,
  class: "row-err"
};
const _hoisted_30 = {
  key: 0,
  class: "img-line"
};
const _hoisted_31 = ["value", "placeholder", "onInput"];
const _hoisted_32 = ["title", "onClick"];
const _hoisted_33 = ["src"];
const _hoisted_34 = ["onUpdate:modelValue", "placeholder", "inputmode"];
const _hoisted_35 = { class: "grid-foot" };
const _hoisted_36 = { class: "tail-card" };
const _hoisted_37 = { class: "tail-ico" };
const _hoisted_38 = { class: "sheet" };
const _hoisted_39 = { class: "sheet-head" };
const _hoisted_40 = { class: "sheet-body" };
const _hoisted_41 = { class: "edit-grid" };
const _hoisted_42 = { key: 0 };
const _hoisted_43 = {
  key: 0,
  class: "img-edit-block"
};
const _hoisted_44 = { class: "img-tools" };
const _hoisted_45 = {
  key: 0,
  class: "img-choice"
};
const _hoisted_46 = ["src"];
const _hoisted_47 = {
  key: 1,
  class: "img-choice-item current"
};
const _hoisted_48 = ["src"];
const _hoisted_49 = { key: 1 };
const _hoisted_50 = { key: 2 };
const _hoisted_51 = ["onUpdate:modelValue", "placeholder"];
const _hoisted_52 = ["onUpdate:modelValue", "placeholder", "inputmode"];
const _hoisted_53 = { key: 2 };
const _hoisted_54 = { class: "sheet" };
const _hoisted_55 = { class: "sheet-head" };
const _hoisted_56 = { class: "sheet-body" };
const _hoisted_57 = { class: "sheet-foot" };
const _hoisted_58 = { class: "modal" };
const _hoisted_59 = { class: "modal-ico" };
const _hoisted_60 = { class: "modal-actions" };
const _hoisted_61 = {
  key: 3,
  class: "toast"
};
const DRAFT_KEY = "bz83_bulk_import_draft_v1";
const HANDOFF_KEY = "bz83_bulk_import_handoff";
const IMG_ASPECT = 4 / 3;
const COL_WIDTH_KEY = "bz83_bulk_import_col_widths_v1";
const _sfc_main = {
  __name: "ImportToolApp",
  setup(__props) {
    const HOST_ENABLED = new URLSearchParams(location.search).get("host") === "1";
    const COLS = [
      { i: 0, k: "name", label: "商品名称", w: 140, ph: "如 街景胶带整卷", req: true, hint: "导入时靠名称认商品，同名会按「更新 / 跳过 / 另建」处理" },
      { i: 1, k: "price", label: "售价", w: 82, ph: "0.00", req: true, type: "number", hint: "必须大于 0" },
      { i: 2, k: "cost", label: "商品成本", w: 88, ph: "0.00", type: "number", hint: "进价，用来算毛利" },
      { i: 3, k: "other", label: "其他成本", w: 88, ph: "0.00", type: "number", hint: "包装、耗材等" },
      { i: 4, k: "stock", label: "库存", w: 76, ph: "0", type: "number", hint: "可填小数，称重商品也用它" },
      { i: 5, k: "cat", label: "分类", w: 152, ph: "胶带 / 分装", hint: "一级 / 二级，用斜杠或竖线分隔" },
      { i: 6, k: "barcode", label: "条形码", w: 130, ph: "扫码或手填", hint: "12 / 13 位都能扫" },
      { i: 7, k: "trace", label: "追溯码", w: 116, ph: "批次 / 来源", hint: "自己记批次用，可空" },
      { i: 8, k: "unit", label: "单位", w: 62, ph: "件" },
      { i: 9, k: "step", label: "步长", w: 62, ph: "1", type: "number", hint: "称重填 0.01" },
      { i: 10, k: "low", label: "低库存阈值", w: 86, ph: "5", type: "number", hint: "0 表示不提醒" },
      { i: 11, k: "desc", label: "商品描述", w: 220, ph: "一句话说明，可空", long: true },
      { i: 12, k: "img", label: "图片链接 / 主图", w: 208, ph: "https://… 或点右侧上传", hint: "对应商品主图；可贴链接，也可上传" },
      { i: 13, k: "split", label: "分装来源", w: 136, ph: "母商品名", hint: "从整卷拆出来时填" },
      { i: 14, k: "per", label: "每卷可拆", w: 78, ph: "份数", type: "number" }
    ];
    const rows = ref([]);
    const gridEl = ref(null);
    const widths = ref(COLS.map((c) => c.w));
    const gridWidth = computed(() => widths.value.reduce((a, b) => a + b, 0));
    let colDrag = null;
    const saveState = ref("本机草稿");
    const toast = ref("");
    let toastTimer = null;
    const editorOpen = ref(false);
    const editIndex = ref(-1);
    const draft = ref(emptyRow());
    const editMeta = ref({});
    const pasteOpen = ref(false);
    const pasteText = ref("");
    const handoffOpen = ref(false);
    const sending = ref(false);
    function emptyRow() {
      return new Array(IMP_COLS.length).fill("");
    }
    function padRow(r) {
      const out = emptyRow();
      for (let i = 0; i < out.length; i++) out[i] = r && r[i] != null ? String(r[i]) : "";
      if (r && r.__imgMeta) out.__imgMeta = { ...r.__imgMeta };
      return out;
    }
    function metaOf(r) {
      if (!r.__imgMeta) r.__imgMeta = { original: "", preview: "", localRef: "" };
      return r.__imgMeta;
    }
    function rowHasContent(r) {
      return (r || []).some((v) => String(v == null ? "" : v).trim() !== "");
    }
    function trimRow(r) {
      return r.map((v) => String(v == null ? "" : v).trim());
    }
    function say(text) {
      toast.value = text;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        toast.value = "";
      }, 2600);
    }
    function saveDraft() {
      try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify({ v: 1, rows: rows.value, at: Date.now() }));
        saveState.value = "已自动存草稿";
      } catch (e) {
        saveState.value = "草稿存不下，先导出";
      }
    }
    let saveTimer = null;
    watch(rows, () => {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(saveDraft, 450);
    }, { deep: true });
    function restoreDraft() {
      try {
        const raw = localStorage.getItem(DRAFT_KEY);
        const obj = raw ? JSON.parse(raw) : null;
        if (obj && Array.isArray(obj.rows)) rows.value = obj.rows.map(padRow);
      } catch (e) {
      }
      if (!rows.value.length) addRows(8, false);
      else if (rows.value.length < 4) addRows(4 - rows.value.length, false);
    }
    function addRows(n = 1, scroll = true) {
      for (let i = 0; i < n; i++) rows.value.push(emptyRow());
      if (scroll) {
        nextTick(() => {
          if (gridEl.value) gridEl.value.scrollTop = gridEl.value.scrollHeight;
        });
      }
    }
    function saveColWidths() {
      try {
        localStorage.setItem(COL_WIDTH_KEY, JSON.stringify(widths.value));
      } catch (e) {
      }
    }
    function restoreColWidths() {
      try {
        const raw = localStorage.getItem(COL_WIDTH_KEY);
        const arr = raw ? JSON.parse(raw) : null;
        if (!Array.isArray(arr) || arr.length !== COLS.length) return;
        widths.value = arr.map((v, i) => {
          const n = Number(v);
          const min = i === 0 ? 104 : 44;
          return Number.isFinite(n) ? Math.max(min, Math.min(520, Math.round(n))) : COLS[i].w;
        });
      } catch (e) {
      }
    }
    function resetColWidth(ci) {
      widths.value[ci] = COLS[ci].w;
      saveColWidths();
    }
    function startColResize(e, ci) {
      if (e.button != null && e.button !== 0) return;
      e.preventDefault();
      colDrag = { ci, startX: e.clientX, startW: widths.value[ci] };
      window.addEventListener("pointermove", onColResize);
      window.addEventListener("pointerup", stopColResize);
      window.addEventListener("pointercancel", stopColResize);
      document.body.classList.add("col-resizing");
    }
    function onColResize(e) {
      if (!colDrag) return;
      const min = colDrag.ci === 0 ? 104 : 44;
      const next = Math.round(colDrag.startW + (e.clientX - colDrag.startX));
      widths.value[colDrag.ci] = Math.max(min, Math.min(520, next));
    }
    function stopColResize() {
      if (!colDrag) return;
      colDrag = null;
      window.removeEventListener("pointermove", onColResize);
      window.removeEventListener("pointerup", stopColResize);
      window.removeEventListener("pointercancel", stopColResize);
      document.body.classList.remove("col-resizing");
      saveColWidths();
    }
    function dropEmpty() {
      const kept = rows.value.filter(rowHasContent);
      rows.value = kept.length ? kept : [emptyRow()];
      addRows(Math.max(0, 4 - rows.value.length), false);
      say("空行已收掉，剩 " + dataRows.value.length + " 行");
    }
    function errorsOf(r) {
      const e = [];
      const name = String(r[0] || "").trim();
      const price = String(r[1] || "").trim();
      if (!name) e.push("缺名称");
      if (!price) e.push("缺售价");
      else if (!isFinite(Number(price)) || Number(price) <= 0) e.push("售价要大于 0");
      const stock = String(r[4] || "").trim();
      if (stock && (!isFinite(Number(stock)) || Number(stock) < 0)) e.push("库存要是 0 或正数");
      const step = String(r[9] || "").trim();
      if (step && (!isFinite(Number(step)) || Number(step) <= 0)) e.push("步长要大于 0");
      const low = String(r[10] || "").trim();
      if (low && (!isFinite(Number(low)) || Number(low) < 0)) e.push("阈值要是 0 或正数");
      const split = String(r[13] || "").trim();
      const per = String(r[14] || "").trim();
      if (per && (!split || !isFinite(Number(per)) || Number(per) <= 0)) e.push("填了每卷可拆，就要写分装来源");
      return e;
    }
    const dataRows = computed(() => rows.value.filter(rowHasContent));
    const errorRows = computed(() => dataRows.value.filter((r) => errorsOf(r).length));
    const stats = computed(() => ({
      rows: dataRows.value.length,
      bad: errorRows.value.length,
      img: statsImgCount(),
      split: dataRows.value.filter((r) => String(r[13] || "").trim()).length
    }));
    function rowError(r) {
      return errorsOf(r)[0] || "";
    }
    function imgUrl(v) {
      const s = String(v || "").trim();
      return /^(https?:\/\/|data:image\/)/i.test(s) ? s : "";
    }
    function imgPreview(r) {
      const meta = r && r.__imgMeta;
      if (meta && meta.preview) return meta.preview;
      return imgUrl(r && r[12]);
    }
    function imgText(r) {
      const v = String(r && r[12] || "").trim();
      return isBulkImageRef(v) || /^data:image\//i.test(v) ? "" : v;
    }
    function rowHasImg(r) {
      return !!imgPreview(r) || isBulkImageRef(r && r[12]);
    }
    function statsImgCount() {
      return dataRows.value.filter((r) => rowHasImg(r)).length;
    }
    function imgBroken(e) {
      e.target.style.display = "none";
    }
    function imgActionTitle(r) {
      if (!imgPreview(r)) return "上传一张商品主图";
      const meta = r && r.__imgMeta;
      return meta && meta.original || String(r[12] || "").startsWith("data:image") ? "重新裁剪这张主图" : "换一张商品主图";
    }
    const cropOpen = ref(false);
    const cropSrc = ref("");
    const cropBusy = ref(false);
    const fileEl = ref(null);
    const batchFileEl = ref(null);
    const batchBusy = ref(false);
    let fileTarget = null;
    let cropTarget = null;
    function pickImageFor(target) {
      if (cropBusy.value) return;
      fileTarget = target;
      if (fileEl.value) {
        fileEl.value.value = "";
        fileEl.value.click();
      }
    }
    function readFileAsDataUrl(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("read-failed"));
        reader.onload = (ev) => resolve(ev.target.result);
        reader.readAsDataURL(file);
      });
    }
    async function onImageFile(e) {
      const f = e.target.files && e.target.files[0];
      e.target.value = "";
      if (!f || !fileTarget) return;
      if (!/^image\//.test(f.type)) {
        say("请选择图片文件");
        return;
      }
      try {
        const dataUrl = await readFileAsDataUrl(f);
        const target = fileTarget;
        target.meta.original = dataUrl;
        cropTarget = target;
        cropSrc.value = dataUrl;
        cropOpen.value = true;
      } catch (err) {
        say("这张图读不出来，换一张试试");
      } finally {
        fileTarget = null;
      }
    }
    function pickForRow(r) {
      pickImageFor({ row: r, meta: metaOf(r) });
    }
    function pickForDraft() {
      pickImageFor({ row: draft.value, meta: editMeta.value });
    }
    async function cropCurrentForRow(r) {
      const meta = metaOf(r);
      const preview = imgPreview(r);
      let src = meta.original || (preview.startsWith("data:image") ? preview : "");
      if (!src && isBulkImageRef(r[12])) {
        const rec = await getBulkImage(r[12]);
        if (rec) {
          src = rec.original || rec.dataUrl;
          meta.original = src;
        }
      }
      if (!src) {
        pickForRow(r);
        return;
      }
      cropTarget = { row: r, meta };
      cropSrc.value = src;
      cropOpen.value = true;
    }
    async function cropCurrentForDraft() {
      if (!draftCanRecrop.value) {
        pickForDraft();
        return;
      }
      const meta = editMeta.value;
      let src = meta.original || draftPreview.value || imgUrl(draft.value[12]);
      if (!src && isBulkImageRef(draft.value[12])) {
        const rec = await getBulkImage(draft.value[12]);
        if (rec) {
          src = rec.original || rec.dataUrl;
          meta.original = src;
        }
      }
      if (!src) {
        pickForDraft();
        return;
      }
      cropTarget = { row: draft.value, meta };
      cropSrc.value = src;
      cropOpen.value = true;
    }
    async function onCropConfirm(r) {
      const target = cropTarget;
      if (!target) {
        cropOpen.value = false;
        return;
      }
      const meta = target.meta;
      const original = meta.original || cropSrc.value || r.dataUrl;
      meta.original = original;
      meta.preview = r.dataUrl;
      cropBusy.value = true;
      try {
        if (HOST_ENABLED) {
          try {
            const url = await uploadToImgHost(r.blob);
            target.row[12] = url;
            meta.preview = url;
            meta.localRef = "";
            say("已裁剪 " + r.width + "×" + r.height + "，已传图床");
            return;
          } catch (err) {
            say("图床没传上，先存本机 4:3 图");
          }
        }
        const saved = await putBulkImage({ dataUrl: r.dataUrl, original, width: r.width, height: r.height });
        target.row[12] = saved.ref;
        meta.localRef = saved.ref;
        meta.preview = r.dataUrl;
        if (!HOST_ENABLED) say("已裁剪 " + r.width + "×" + r.height + "，图片暂存在本机");
      } catch (err) {
        say("图片暂存失败，换一张或先导出 Excel");
      } finally {
        cropBusy.value = false;
        cropOpen.value = false;
        cropTarget = null;
        cropSrc.value = "";
      }
    }
    function pickBatchImages() {
      if (batchBusy.value) return;
      if (batchFileEl.value) {
        batchFileEl.value.value = "";
        batchFileEl.value.click();
      }
    }
    function batchTargets(count) {
      const picked = [];
      rows.value.forEach((r, i) => {
        if (rowHasContent(r) && !rowHasImg(r)) picked.push(i);
      });
      rows.value.forEach((r, i) => {
        if (!rowHasContent(r) && !rowHasImg(r) && !picked.includes(i)) picked.push(i);
      });
      while (picked.length < count) {
        rows.value.push(emptyRow());
        picked.push(rows.value.length - 1);
      }
      return picked.slice(0, count);
    }
    function loadImage(src) {
      return new Promise((resolve, reject) => {
        const im = new Image();
        im.onload = () => resolve(im);
        im.onerror = () => reject(new Error("image-load-failed"));
        im.src = src;
      });
    }
    function canvasToBlob(cv) {
      return new Promise((resolve, reject) => {
        cv.toBlob((b) => b ? resolve(b) : reject(new Error("blob-failed")), "image/jpeg", 0.84);
      });
    }
    async function centerCropImage(src) {
      const img = await loadImage(src);
      const nw = img.naturalWidth || 1;
      const nh = img.naturalHeight || 1;
      let sw = nw;
      let sh = Math.round(sw / IMG_ASPECT);
      if (sh > nh) {
        sh = nh;
        sw = Math.round(sh * IMG_ASPECT);
      }
      const sx = Math.round((nw - sw) / 2);
      const sy = Math.round((nh - sh) / 2);
      const cv = document.createElement("canvas");
      cv.width = 600;
      cv.height = 450;
      const ctx = cv.getContext("2d");
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
      return {
        blob: await canvasToBlob(cv),
        dataUrl: cv.toDataURL("image/jpeg", 0.84),
        width: cv.width,
        height: cv.height
      };
    }
    async function assignBatchImage(row, original, out) {
      const meta = metaOf(row);
      if (HOST_ENABLED) {
        try {
          const url = await uploadToImgHost(out.blob);
          row[12] = url;
          meta.original = original;
          meta.preview = url;
          meta.localRef = "";
          return "host";
        } catch (e) {
        }
      }
      const saved = await putBulkImage({
        dataUrl: out.dataUrl,
        original,
        width: out.width,
        height: out.height
      });
      row[12] = saved.ref;
      meta.original = original;
      meta.preview = out.dataUrl;
      meta.localRef = saved.ref;
      return "local";
    }
    async function onBatchFiles(e) {
      const list = Array.from(e.target.files || []).filter((f) => /^image\//.test(f.type || ""));
      e.target.value = "";
      if (!list.length) {
        say("这次没选到图片");
        return;
      }
      if (batchBusy.value) return;
      list.sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "zh-CN", { numeric: true }));
      const targets = batchTargets(list.length);
      batchBusy.value = true;
      let ok = 0;
      let failed = 0;
      let localCount = 0;
      let cursor = 0;
      try {
        for (let i = 0; i < list.length; i++) {
          say("正在按顺序配图 " + (i + 1) + "/" + list.length + "…");
          try {
            const original = await readFileAsDataUrl(list[i]);
            const out = await centerCropImage(original);
            const mode = await assignBatchImage(rows.value[targets[cursor]], original, out);
            if (mode === "local") localCount++;
            cursor++;
            ok++;
          } catch (err) {
            failed++;
          }
        }
        saveDraft();
        const bits = ["已按顺序配好 " + ok + " 张"];
        if (localCount) bits.push(localCount + " 张暂存在本机");
        if (failed) bits.push(failed + " 张没读出来");
        say(bits.join("，") + "；点行首「⋯」可逐张重裁");
      } finally {
        batchBusy.value = false;
      }
    }
    function cropDraftFrom(src) {
      if (!src) return;
      cropTarget = { row: draft.value, meta: editMeta.value };
      cropSrc.value = src;
      cropOpen.value = true;
    }
    function clearDraftImage() {
      draft.value[12] = "";
      editMeta.value = { original: "", preview: "", localRef: "" };
    }
    function onImgInput(e, r, meta) {
      const v = String(e.target.value || "").trim();
      r[12] = v;
      meta.original = "";
      meta.localRef = "";
      meta.preview = imgUrl(v);
    }
    async function hydrateLocalImages() {
      for (const r of rows.value) {
        if (!isBulkImageRef(r[12])) continue;
        const rec = await getBulkImage(r[12]);
        if (!rec) continue;
        const meta = metaOf(r);
        meta.preview = rec.dataUrl;
        meta.original = rec.original || rec.dataUrl;
        meta.localRef = r[12];
      }
    }
    function editRow(i) {
      editIndex.value = i;
      draft.value = [...rows.value[i]];
      editMeta.value = { ...metaOf(rows.value[i]) };
      editorOpen.value = true;
    }
    function saveEditor() {
      if (editIndex.value < 0) return;
      const next = padRow(draft.value);
      next.__imgMeta = { ...editMeta.value };
      rows.value[editIndex.value] = next;
      editMeta.value = {};
      editorOpen.value = false;
      editIndex.value = -1;
    }
    function duplicateRow() {
      if (editIndex.value < 0) return;
      const copy = padRow(rows.value[editIndex.value]);
      copy.__imgMeta = { ...metaOf(rows.value[editIndex.value]) };
      rows.value.splice(editIndex.value + 1, 0, copy);
      editorOpen.value = false;
      say("已复制一行，接着改");
    }
    function deleteRow() {
      if (editIndex.value < 0) return;
      const gone = rows.value[editIndex.value];
      if (gone && isBulkImageRef(gone[12])) deleteBulkImages([gone[12]]);
      rows.value.splice(editIndex.value, 1);
      if (!rows.value.length) addRows(4, false);
      editorOpen.value = false;
      editIndex.value = -1;
      say("这一行已删除");
    }
    const draftErrors = computed(() => errorsOf(draft.value));
    const draftPreview = computed(() => editMeta.value && editMeta.value.preview || imgUrl(draft.value[12]));
    const draftCanRecrop = computed(() => !!(editMeta.value.original || (draftPreview.value || "").startsWith("data:image")));
    const draftImgText = computed({
      get: () => imgText(draft.value),
      set: (v) => {
        const t = String(v || "").trim();
        draft.value[12] = t;
        const m = editMeta.value;
        m.original = "";
        m.localRef = "";
        m.preview = imgUrl(t);
      }
    });
    function pasteFromClipboard() {
      if (!navigator.clipboard || !navigator.clipboard.readText) {
        say("浏览器不让读剪贴板，点输入框长按粘贴也一样");
        return;
      }
      navigator.clipboard.readText().then((t) => {
        pasteText.value = t;
      }).catch(() => {
        say("没读到剪贴板，点输入框长按粘贴也一样");
      });
    }
    function appendTable(table, fromFile) {
      const data = table.filter((r) => r && r.some((c) => String(c == null ? "" : c).trim() !== ""));
      if (!data.length) {
        say("没读到内容");
        return 0;
      }
      let out = [];
      const headMap = detectMap(data[0] || []);
      if (headMap.name != null && headMap.price != null) {
        out = buildRows(data, 0, headMap).map(productToRow);
      } else {
        out = data.map((r) => padRow(r.slice(0, IMP_COLS.length)));
      }
      out = out.filter(rowHasContent);
      if (!out.length) {
        say("这些行里没有可用的商品");
        return 0;
      }
      rows.value = rows.value.filter(rowHasContent).concat(out);
      addRows(Math.max(0, 5 - rows.value.length), false);
      say((fromFile ? "读入 " : "粘贴了 ") + out.length + " 行，检查一下再导入");
      return out.length;
    }
    function doPaste() {
      const text = String(pasteText.value || "").replace(/^\uFEFF/, "").trim();
      if (!text) {
        say("先粘贴点内容");
        return;
      }
      let table = [];
      if (text.indexOf("	") >= 0) {
        table = text.split(/\r?\n/).filter((l) => l.trim() !== "").map((l) => l.split("	"));
      } else {
        table = parseCSV(text);
      }
      if (appendTable(table, false)) {
        pasteOpen.value = false;
        pasteText.value = "";
      }
    }
    async function onFile(e) {
      const f = e.target.files && e.target.files[0];
      e.target.value = "";
      if (!f) return;
      try {
        const { raw } = await readTableFile(f);
        let head = null;
        for (let i = 0; i < Math.min(6, raw.length); i++) {
          const map = detectMap(raw[i] || []);
          if (map.name != null && map.price != null) {
            head = { idx: i, map };
            break;
          }
        }
        if (!head) {
          say("没认出表头：前 6 行要同时有「商品名称」和「售价」");
          return;
        }
        appendTable(raw.slice(head.idx), true);
      } catch (err) {
        say(err && err.message ? err.message : "这个文件读不出来，另存为 xlsx / csv 再试");
      }
    }
    function downloadBlob(name, data, mime) {
      const blob = data instanceof Blob ? data : new Blob([data], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4e3);
    }
    function downloadTemplate() {
      downloadBlob("83摊盈助手-商品导入模板-含示例.csv", new Blob([templateCSV()], { type: "text/csv;charset=utf-8" }));
      say("模板已下载：15 列 + 4 条示例");
    }
    function productToRow(p) {
      const n = (v) => v == null || v === "" || !isFinite(Number(v)) ? "" : String(v);
      const cat = p.catPath || (p.catParent && p.cat ? p.catParent + " / " + p.cat : p.cat || "");
      return padRow([
        p.name || "",
        n(p.price),
        n(p.cost),
        n(p.other),
        n(p.stock),
        cat,
        p.barcode || "",
        p.traceCode || "",
        p.unit || "",
        n(p.step),
        p.lowStock == null ? "" : String(p.lowStock),
        p.desc || "",
        p.img || "",
        p.splitFrom || "",
        p.splitPer ? String(p.splitPer) : ""
      ]);
    }
    function exportXlsx(silent) {
      let localImgs = 0;
      const data = dataRows.value.map((r) => {
        const row = trimRow(r);
        if (isBulkImageRef(row[12])) {
          row[12] = "";
          localImgs++;
        }
        return row;
      });
      if (!data.length) {
        say("先填至少一款商品");
        return false;
      }
      if (errorRows.value.length) {
        const first = rows.value.findIndex((r) => rowHasContent(r) && errorsOf(r).length);
        if (first >= 0) editRow(first);
        say("还有 " + errorRows.value.length + " 行没填对，先补名称和售价");
        return false;
      }
      const out = [IMP_COLS.map((v) => ({ v, s: STYLE.head }))];
      data.forEach((r) => {
        out.push(r.map((v, i) => {
          if (i === 11 || i === 12) return { v, s: STYLE.wrapBorder };
          if (i === 1 || i === 2 || i === 3) return { v: Number(v) || 0, s: STYLE.moneyTop };
          if ((i === 4 || i === 9 || i === 10 || i === 14) && v !== "" && isFinite(Number(v))) {
            return { v: Number(v), s: STYLE.top };
          }
          return { v, s: STYLE.top };
        }));
      });
      const visualWidth = (v) => Array.from(String(v || "")).reduce((n, ch) => n + (/[^\x00-\xff]/.test(ch) ? 2 : 1), 0);
      const lineCount = (v, width) => String(v || "").split("\n").reduce((n, part) => n + Math.max(1, Math.ceil(visualWidth(part) / width)), 0);
      const heights = {};
      out.slice(1).forEach((r, i) => {
        const lines = Math.max(lineCount(r[11].v, 36), lineCount(r[12].v, 36), 1);
        heights[i + 2] = Math.min(180, Math.max(22, lines * 16 + 8));
      });
      const bytes = buildXlsx([{
        name: "商品导入",
        cols: [20, 9, 9, 9, 9, 18, 17, 17, 7, 7, 9, 38, 38, 18, 9],
        rows: out,
        heights,
        freeze: 1,
        filter: true
      }]);
      const name = "83摊盈助手-商品导入-批量录入-" + (/* @__PURE__ */ new Date()).toISOString().slice(0, 10) + ".xlsx";
      downloadBlob(name, bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      if (!silent) say("已导出 " + data.length + " 行 Excel" + (localImgs ? "；" + localImgs + " 张本机图没写进表格，送回账本才会带上" : "，回账本「导入商品」选它"));
      return true;
    }
    function sendToLedger() {
      if (sending.value) return;
      const data = dataRows.value.map(trimRow);
      if (!data.length) {
        say("先填至少一款商品");
        return;
      }
      if (errorRows.value.length) {
        const first = rows.value.findIndex((r) => rowHasContent(r) && errorsOf(r).length);
        if (first >= 0) editRow(first);
        say("还有 " + errorRows.value.length + " 行没填对，先补名称和售价");
        return;
      }
      const payload = { v: 1, type: "83-bulk-import", at: Date.now(), rows: data };
      try {
        localStorage.setItem(HANDOFF_KEY, JSON.stringify(payload));
      } catch (e) {
        say("行数太多，浏览器存不下，先导出 Excel 再手动选文件");
        exportXlsx(true);
        return;
      }
      sending.value = true;
      if (window.opener && !window.opener.closed) {
        try {
          window.opener.postMessage({ type: "83-bulk-import", rows: data, at: payload.at, host: HOST_ENABLED }, location.origin);
        } catch (e) {
        }
        try {
          window.opener.focus();
        } catch (e) {
        }
        handoffOpen.value = true;
        setTimeout(() => {
          try {
            window.close();
          } catch (e) {
          }
        }, 900);
        setTimeout(() => {
          sending.value = false;
        }, 1200);
      } else {
        location.href = "./?open=import";
      }
    }
    onMounted(async () => {
      restoreColWidths();
      restoreDraft();
      await hydrateLocalImages();
      document.addEventListener("keydown", onKey);
    });
    onBeforeUnmount(() => {
      document.removeEventListener("keydown", onKey);
      stopColResize();
      clearTimeout(saveTimer);
      clearTimeout(toastTimer);
    });
    function onKey(e) {
      if (e.key === "Escape") {
        if (editorOpen.value) saveEditor();
        else if (pasteOpen.value) pasteOpen.value = false;
        else if (handoffOpen.value) handoffOpen.value = false;
      }
    }
    return (_ctx, _cache) => {
      return openBlock(), createElementBlock("div", _hoisted_1, [
        createBaseVNode("header", _hoisted_2, [
          createBaseVNode("a", _hoisted_3, [
            createVNode(_sfc_main$1, {
              name: "back",
              size: 15
            }),
            _cache[14] || (_cache[14] = createBaseVNode("span", null, "返回账本", -1))
          ]),
          createBaseVNode("div", _hoisted_4, [
            createVNode(BrandMark, { size: 30 }),
            _cache[15] || (_cache[15] = createBaseVNode("span", null, [
              createBaseVNode("b", null, "批量录入商品"),
              createBaseVNode("small", null, "83摊盈助手 · 商品导入前置页")
            ], -1))
          ]),
          _cache[16] || (_cache[16] = createBaseVNode("span", { class: "col-badge" }, "15 列对齐", -1))
        ]),
        createBaseVNode("main", _hoisted_5, [
          createBaseVNode("section", _hoisted_6, [
            createBaseVNode("div", _hoisted_7, [
              _cache[20] || (_cache[20] = createBaseVNode("span", { class: "eyebrow" }, [
                createBaseVNode("i"),
                createTextVNode("商品多的时候，别再一款一款点新增")
              ], -1)),
              _cache[21] || (_cache[21] = createBaseVNode("h1", null, [
                createTextVNode("在表里一次填几十款，"),
                createBaseVNode("br", { class: "br-pc" }),
                createTextVNode("填完直接送回账本。")
              ], -1)),
              _cache[22] || (_cache[22] = createBaseVNode("p", null, "列名、顺序和「商品导入」一模一样，不用记字段。能从 Excel 粘贴，也能导入现成表格；图片链接填上就能预览。", -1)),
              createBaseVNode("div", _hoisted_8, [
                createBaseVNode("button", {
                  class: "btn primary",
                  type: "button",
                  onClick: _cache[0] || (_cache[0] = ($event) => addRows(10))
                }, [
                  createVNode(_sfc_main$1, {
                    name: "plus",
                    size: 15
                  }),
                  _cache[17] || (_cache[17] = createTextVNode("一次加 10 行 ", -1))
                ]),
                createBaseVNode("button", {
                  class: "btn",
                  type: "button",
                  onClick: _cache[1] || (_cache[1] = ($event) => pasteOpen.value = true)
                }, [
                  createVNode(_sfc_main$1, {
                    name: "list",
                    size: 15
                  }),
                  _cache[18] || (_cache[18] = createTextVNode("从 Excel 粘贴 ", -1))
                ]),
                createBaseVNode("label", _hoisted_9, [
                  createVNode(_sfc_main$1, {
                    name: "upload",
                    size: 15
                  }),
                  _cache[19] || (_cache[19] = createTextVNode("导入表格 ", -1)),
                  createBaseVNode("input", {
                    type: "file",
                    accept: ".xlsx,.xls,.csv,text/csv",
                    onChange: onFile
                  }, null, 32)
                ])
              ])
            ]),
            createBaseVNode("div", _hoisted_10, [
              createBaseVNode("div", _hoisted_11, [
                createBaseVNode("b", null, toDisplayString(stats.value.rows), 1),
                _cache[23] || (_cache[23] = createBaseVNode("span", null, "行有内容", -1))
              ]),
              createBaseVNode("div", {
                class: normalizeClass(["stat", { warn: stats.value.bad }])
              }, [
                createBaseVNode("b", null, toDisplayString(stats.value.bad), 1),
                _cache[24] || (_cache[24] = createBaseVNode("span", null, "行待补", -1))
              ], 2),
              createBaseVNode("div", _hoisted_12, [
                createBaseVNode("b", null, toDisplayString(stats.value.img), 1),
                _cache[25] || (_cache[25] = createBaseVNode("span", null, "张有主图", -1))
              ]),
              createBaseVNode("div", _hoisted_13, [
                createVNode(_sfc_main$1, {
                  name: "box",
                  size: 13
                }),
                _cache[26] || (_cache[26] = createTextVNode("数据只在这台设备的浏览器里，不上传", -1))
              ])
            ])
          ]),
          _cache[32] || (_cache[32] = createStaticVNode('<section class="steps" aria-label="使用步骤" data-v-b30b3261><div class="step" data-v-b30b3261><em data-v-b30b3261>1</em><span data-v-b30b3261><b data-v-b30b3261>粘贴或导入</b><small data-v-b30b3261>从 Excel 选一整块复制，粘进来自动分列</small></span></div><div class="step" data-v-b30b3261><em data-v-b30b3261>2</em><span data-v-b30b3261><b data-v-b30b3261>补名称和售价</b><small data-v-b30b3261>红框行点「⋯」单独改，图片链接可预览</small></span></div><div class="step" data-v-b30b3261><em data-v-b30b3261>3</em><span data-v-b30b3261><b data-v-b30b3261>送回账本导入</b><small data-v-b30b3261>自动打开「导入商品」，预览后确认</small></span></div></section>', 1)),
          createBaseVNode("section", _hoisted_14, [
            createBaseVNode("div", _hoisted_15, [
              createBaseVNode("div", _hoisted_16, [
                _cache[27] || (_cache[27] = createBaseVNode("b", null, "商品清单", -1)),
                createBaseVNode("span", null, toDisplayString(saveState.value) + " · 空行不会导出", 1)
              ]),
              createBaseVNode("div", _hoisted_17, [
                createBaseVNode("button", {
                  class: "btn sm",
                  type: "button",
                  disabled: batchBusy.value,
                  onClick: pickBatchImages
                }, [
                  createVNode(_sfc_main$1, {
                    name: "upload",
                    size: 13
                  }),
                  createTextVNode(toDisplayString(batchBusy.value ? "正在配图…" : "批量传图"), 1)
                ], 8, _hoisted_18),
                createBaseVNode("button", {
                  class: "btn sm",
                  type: "button",
                  onClick: downloadTemplate
                }, "下载模板"),
                createBaseVNode("button", {
                  class: "btn sm",
                  type: "button",
                  onClick: _cache[2] || (_cache[2] = ($event) => exportXlsx(false))
                }, "导出 Excel"),
                createBaseVNode("button", {
                  class: "btn sm primary",
                  type: "button",
                  disabled: sending.value,
                  onClick: sendToLedger
                }, toDisplayString(sending.value ? "正在送回…" : "送去账本导入"), 9, _hoisted_19)
              ])
            ]),
            createBaseVNode("div", _hoisted_20, [
              _cache[30] || (_cache[30] = createBaseVNode("span", null, [
                createBaseVNode("i", { class: "dot jade" }),
                createTextVNode("横向滑动看后面几列；拖表头右边调列宽，双击复位")
              ], -1)),
              stats.value.bad ? (openBlock(), createElementBlock("span", _hoisted_21, [
                _cache[28] || (_cache[28] = createBaseVNode("i", { class: "dot clay" }, null, -1)),
                createTextVNode(toDisplayString(stats.value.bad) + " 行待补，点行首「⋯」改", 1)
              ])) : (openBlock(), createElementBlock("span", _hoisted_22, [..._cache[29] || (_cache[29] = [
                createBaseVNode("i", { class: "dot jade" }, null, -1),
                createTextVNode("当前行都填对了", -1)
              ])]))
            ]),
            createBaseVNode("div", {
              ref_key: "gridEl",
              ref: gridEl,
              class: "grid-wrap"
            }, [
              createBaseVNode("table", {
                class: "grid",
                style: normalizeStyle({ width: gridWidth.value + "px" })
              }, [
                createBaseVNode("colgroup", null, [
                  (openBlock(), createElementBlock(Fragment, null, renderList(COLS, (c, ci) => {
                    return createBaseVNode("col", {
                      key: c.k,
                      style: normalizeStyle({ width: widths.value[ci] + "px" })
                    }, null, 4);
                  }), 64))
                ]),
                createBaseVNode("thead", null, [
                  createBaseVNode("tr", null, [
                    (openBlock(), createElementBlock(Fragment, null, renderList(COLS, (c, ci) => {
                      return createBaseVNode("th", {
                        key: c.k,
                        class: normalizeClass({ "name-th": ci === 0 }),
                        style: normalizeStyle({ left: ci === 0 ? "0px" : "" })
                      }, [
                        createBaseVNode("span", null, [
                          createTextVNode(toDisplayString(c.label), 1),
                          c.req ? (openBlock(), createElementBlock("em", _hoisted_23, "*")) : createCommentVNode("", true)
                        ]),
                        createBaseVNode("i", {
                          class: "col-grip",
                          title: "拖动调整列宽，双击复位：" + c.label,
                          onPointerdown: withModifiers(($event) => startColResize($event, ci), ["stop", "prevent"]),
                          onDblclick: withModifiers(($event) => resetColWidth(ci), ["stop", "prevent"])
                        }, null, 40, _hoisted_24)
                      ], 6);
                    }), 64))
                  ])
                ]),
                createBaseVNode("tbody", null, [
                  (openBlock(true), createElementBlock(Fragment, null, renderList(rows.value, (r, ri) => {
                    return openBlock(), createElementBlock("tr", {
                      key: ri,
                      class: normalizeClass({ bad: rowHasContent(r) && errorsOf(r).length })
                    }, [
                      createBaseVNode("td", {
                        class: normalizeClass(["name-cell", { "name-th": true }])
                      }, [
                        createBaseVNode("div", _hoisted_25, [
                          createBaseVNode("span", _hoisted_26, toDisplayString(ri + 1), 1),
                          withDirectives(createBaseVNode("input", {
                            "onUpdate:modelValue": ($event) => r[0] = $event,
                            placeholder: COLS[0].ph,
                            autocomplete: "off"
                          }, null, 8, _hoisted_27), [
                            [vModelText, r[0]]
                          ]),
                          createBaseVNode("button", {
                            class: "row-more",
                            type: "button",
                            "aria-label": "编辑这一行",
                            onClick: ($event) => editRow(ri)
                          }, [
                            createVNode(_sfc_main$1, {
                              name: "dots",
                              size: 15
                            })
                          ], 8, _hoisted_28)
                        ]),
                        rowHasContent(r) && rowError(r) ? (openBlock(), createElementBlock("span", _hoisted_29, toDisplayString(rowError(r)), 1)) : createCommentVNode("", true)
                      ]),
                      (openBlock(true), createElementBlock(Fragment, null, renderList(COLS.slice(1), (c) => {
                        return openBlock(), createElementBlock("td", {
                          key: c.k,
                          class: normalizeClass({ "img-td": c.k === "img" })
                        }, [
                          c.k === "img" ? (openBlock(), createElementBlock("div", _hoisted_30, [
                            createBaseVNode("input", {
                              value: imgText(r),
                              placeholder: c.ph,
                              autocomplete: "off",
                              onInput: ($event) => onImgInput($event, r, metaOf(r))
                            }, null, 40, _hoisted_31),
                            createBaseVNode("button", {
                              class: normalizeClass(["thumb", { empty: !imgPreview(r) }]),
                              type: "button",
                              title: imgActionTitle(r),
                              onClick: ($event) => cropCurrentForRow(r)
                            }, [
                              imgPreview(r) ? (openBlock(), createElementBlock("img", {
                                key: 0,
                                src: imgPreview(r),
                                alt: "",
                                loading: "lazy",
                                onError: imgBroken
                              }, null, 40, _hoisted_33)) : (openBlock(), createBlock(_sfc_main$1, {
                                key: 1,
                                name: "upload",
                                size: 13
                              }))
                            ], 10, _hoisted_32)
                          ])) : withDirectives((openBlock(), createElementBlock("input", {
                            key: 1,
                            "onUpdate:modelValue": ($event) => r[c.i] = $event,
                            placeholder: c.ph,
                            inputmode: c.type === "number" ? "decimal" : "text",
                            autocomplete: "off"
                          }, null, 8, _hoisted_34)), [
                            [vModelText, r[c.i]]
                          ])
                        ], 2);
                      }), 128))
                    ], 2);
                  }), 128))
                ])
              ], 4)
            ], 512),
            createBaseVNode("div", _hoisted_35, [
              createBaseVNode("div", null, [
                createBaseVNode("button", {
                  class: "btn sm",
                  type: "button",
                  onClick: _cache[3] || (_cache[3] = ($event) => addRows(1))
                }, "+ 加一行"),
                createBaseVNode("button", {
                  class: "btn sm",
                  type: "button",
                  onClick: _cache[4] || (_cache[4] = ($event) => addRows(10))
                }, "+ 加 10 行"),
                createBaseVNode("button", {
                  class: "btn sm",
                  type: "button",
                  onClick: dropEmpty
                }, "收掉空行")
              ]),
              createBaseVNode("span", null, toDisplayString(stats.value.rows) + " 行 · " + toDisplayString(stats.value.split) + " 个分装 · 导出为 15 列 xlsx", 1)
            ])
          ]),
          createBaseVNode("section", _hoisted_36, [
            createBaseVNode("div", _hoisted_37, [
              createVNode(_sfc_main$1, {
                name: "box",
                size: 18
              })
            ]),
            _cache[31] || (_cache[31] = createBaseVNode("div", null, [
              createBaseVNode("b", null, "填完为什么还要回账本点一次「导入」？"),
              createBaseVNode("p", null, "这里只负责填表，不直接改商品库。送回账本后，导入页会先给你看预览：多少行会新增、多少行同名、会不会新建分类，确认后才落库，填错了还能退。")
            ], -1))
          ])
        ]),
        editorOpen.value ? (openBlock(), createElementBlock("div", {
          key: 0,
          class: "mask",
          onClick: withModifiers(saveEditor, ["self"])
        }, [
          createBaseVNode("div", _hoisted_38, [
            createBaseVNode("header", _hoisted_39, [
              createBaseVNode("div", null, [
                createBaseVNode("b", null, "第 " + toDisplayString(editIndex.value + 1) + " 行 · 商品详情", 1),
                createBaseVNode("span", null, toDisplayString(draftErrors.value.length ? draftErrors.value.join(" / ") : "这一行已经填对了"), 1)
              ]),
              createBaseVNode("button", {
                class: "icon-btn",
                type: "button",
                "aria-label": "关闭",
                onClick: saveEditor
              }, [
                createVNode(_sfc_main$1, {
                  name: "close",
                  size: 18
                })
              ])
            ]),
            createBaseVNode("div", _hoisted_40, [
              createBaseVNode("div", _hoisted_41, [
                (openBlock(), createElementBlock(Fragment, null, renderList(COLS, (c) => {
                  return createBaseVNode("div", {
                    key: c.k,
                    class: normalizeClass(["edit-field", { wide: c.k === "name" || c.k === "desc" || c.k === "img" }])
                  }, [
                    createBaseVNode("label", null, [
                      createTextVNode(toDisplayString(c.label), 1),
                      c.req ? (openBlock(), createElementBlock("em", _hoisted_42, "*")) : createCommentVNode("", true)
                    ]),
                    c.k === "img" ? (openBlock(), createElementBlock("div", _hoisted_43, [
                      withDirectives(createBaseVNode("input", {
                        "onUpdate:modelValue": _cache[5] || (_cache[5] = ($event) => draftImgText.value = $event),
                        class: "img-url-in",
                        placeholder: "粘贴图片链接，或点「换一张」上传",
                        autocomplete: "off"
                      }, null, 512), [
                        [vModelText, draftImgText.value]
                      ]),
                      createBaseVNode("div", _hoisted_44, [
                        createBaseVNode("button", {
                          class: "btn sm",
                          type: "button",
                          onClick: pickForDraft
                        }, [
                          createVNode(_sfc_main$1, {
                            name: "upload",
                            size: 13
                          }),
                          createTextVNode(toDisplayString(draftPreview.value ? "换一张" : "上传主图"), 1)
                        ]),
                        draftCanRecrop.value ? (openBlock(), createElementBlock("button", {
                          key: 0,
                          class: "btn sm",
                          type: "button",
                          onClick: cropCurrentForDraft
                        }, [
                          createVNode(_sfc_main$1, {
                            name: "edit",
                            size: 13
                          }),
                          _cache[33] || (_cache[33] = createTextVNode("重新裁剪 ", -1))
                        ])) : createCommentVNode("", true),
                        draft.value[12] ? (openBlock(), createElementBlock("button", {
                          key: 1,
                          class: "btn sm danger-ghost",
                          type: "button",
                          onClick: clearDraftImage
                        }, "删除")) : createCommentVNode("", true)
                      ]),
                      editMeta.value.original || draftPreview.value ? (openBlock(), createElementBlock("div", _hoisted_45, [
                        editMeta.value.original ? (openBlock(), createElementBlock("button", {
                          key: 0,
                          class: "img-choice-item",
                          type: "button",
                          title: "用原图重新裁剪",
                          onClick: _cache[6] || (_cache[6] = ($event) => cropDraftFrom(editMeta.value.original))
                        }, [
                          createBaseVNode("img", {
                            src: editMeta.value.original,
                            alt: "原图"
                          }, null, 8, _hoisted_46),
                          _cache[34] || (_cache[34] = createBaseVNode("span", null, "原图 · 重裁", -1))
                        ])) : createCommentVNode("", true),
                        draftPreview.value ? (openBlock(), createElementBlock("div", _hoisted_47, [
                          createBaseVNode("img", {
                            src: draftPreview.value,
                            alt: "当前主图"
                          }, null, 8, _hoisted_48),
                          createBaseVNode("span", null, toDisplayString(editMeta.value.original ? "4:3 主图" : "链接预览"), 1)
                        ])) : createCommentVNode("", true)
                      ])) : createCommentVNode("", true),
                      !editMeta.value.original && draftPreview.value && !draftPreview.value.startsWith("data:") ? (openBlock(), createElementBlock("small", _hoisted_49, "已填图片链接，商品和表格里都会直接预览；想统一成 4:3，点「换一张」上传本地图。")) : (openBlock(), createElementBlock("small", _hoisted_50, toDisplayString(c.hint) + "。上传后自动压成 600×450、4:3，比例不对会默认居中裁剪。", 1))
                    ])) : (openBlock(), createElementBlock(Fragment, { key: 1 }, [
                      c.k === "desc" ? withDirectives((openBlock(), createElementBlock("textarea", {
                        key: 0,
                        "onUpdate:modelValue": ($event) => draft.value[c.i] = $event,
                        rows: "3",
                        placeholder: c.ph
                      }, null, 8, _hoisted_51)), [
                        [vModelText, draft.value[c.i]]
                      ]) : withDirectives((openBlock(), createElementBlock("input", {
                        key: 1,
                        "onUpdate:modelValue": ($event) => draft.value[c.i] = $event,
                        placeholder: c.ph,
                        inputmode: c.type === "number" ? "decimal" : "text",
                        autocomplete: "off"
                      }, null, 8, _hoisted_52)), [
                        [vModelText, draft.value[c.i]]
                      ]),
                      c.hint ? (openBlock(), createElementBlock("small", _hoisted_53, toDisplayString(c.hint), 1)) : createCommentVNode("", true)
                    ], 64))
                  ], 2);
                }), 64))
              ])
            ]),
            createBaseVNode("footer", { class: "sheet-foot" }, [
              createBaseVNode("button", {
                class: "btn danger-ghost",
                type: "button",
                onClick: deleteRow
              }, "删除此行"),
              createBaseVNode("button", {
                class: "btn",
                type: "button",
                onClick: duplicateRow
              }, "复制一行"),
              createBaseVNode("button", {
                class: "btn primary",
                type: "button",
                onClick: saveEditor
              }, "完成")
            ])
          ])
        ])) : createCommentVNode("", true),
        pasteOpen.value ? (openBlock(), createElementBlock("div", {
          key: 1,
          class: "mask",
          onClick: _cache[10] || (_cache[10] = withModifiers(($event) => pasteOpen.value = false, ["self"]))
        }, [
          createBaseVNode("div", _hoisted_54, [
            createBaseVNode("header", _hoisted_55, [
              _cache[35] || (_cache[35] = createBaseVNode("div", null, [
                createBaseVNode("b", null, "从 Excel 粘贴"),
                createBaseVNode("span", null, "整块选中复制，直接粘；第一行有表头也能认")
              ], -1)),
              createBaseVNode("button", {
                class: "icon-btn",
                type: "button",
                "aria-label": "关闭",
                onClick: _cache[7] || (_cache[7] = ($event) => pasteOpen.value = false)
              }, [
                createVNode(_sfc_main$1, {
                  name: "close",
                  size: 18
                })
              ])
            ]),
            createBaseVNode("div", _hoisted_56, [
              withDirectives(createBaseVNode("textarea", {
                "onUpdate:modelValue": _cache[8] || (_cache[8] = ($event) => pasteText.value = $event),
                class: "paste-box",
                rows: "9",
                placeholder: "商品名称	售价	商品成本	其他成本	库存	分类	条形码…\n街景胶带整卷	16.80	8.00	0.40	3	胶带	690000000001…"
              }, null, 512), [
                [vModelText, pasteText.value]
              ]),
              createBaseVNode("div", { class: "paste-tip" }, [
                _cache[36] || (_cache[36] = createBaseVNode("span", null, "没有表头时，按 15 列顺序读；只有名称和售价两列也能先粘进来。", -1)),
                createBaseVNode("button", {
                  class: "btn sm",
                  type: "button",
                  onClick: pasteFromClipboard
                }, "读剪贴板")
              ])
            ]),
            createBaseVNode("footer", _hoisted_57, [
              createBaseVNode("button", {
                class: "btn",
                type: "button",
                onClick: _cache[9] || (_cache[9] = ($event) => pasteOpen.value = false)
              }, "算了"),
              createBaseVNode("button", {
                class: "btn primary",
                type: "button",
                onClick: doPaste
              }, "粘进来")
            ])
          ])
        ])) : createCommentVNode("", true),
        handoffOpen.value ? (openBlock(), createElementBlock("div", {
          key: 2,
          class: "mask",
          onClick: _cache[12] || (_cache[12] = withModifiers(($event) => handoffOpen.value = false, ["self"]))
        }, [
          createBaseVNode("div", _hoisted_58, [
            createBaseVNode("div", _hoisted_59, [
              createVNode(_sfc_main$1, {
                name: "check",
                size: 26
              })
            ]),
            _cache[38] || (_cache[38] = createBaseVNode("b", null, "已送回账本", -1)),
            createBaseVNode("p", null, toDisplayString(stats.value.rows) + " 行商品已经交给「导入商品」，账本那边会自动打开预览。", 1),
            _cache[39] || (_cache[39] = createBaseVNode("div", { class: "modal-steps" }, [
              createBaseVNode("span", null, [
                createBaseVNode("em", null, "1"),
                createTextVNode("看预览：新增 / 同名 / 新分类")
              ]),
              createBaseVNode("span", null, [
                createBaseVNode("em", null, "2"),
                createTextVNode("勾选允许覆盖的字段")
              ]),
              createBaseVNode("span", null, [
                createBaseVNode("em", null, "3"),
                createTextVNode("点「确认导入」才落库")
              ])
            ], -1)),
            createBaseVNode("div", _hoisted_60, [
              _cache[37] || (_cache[37] = createBaseVNode("a", {
                class: "btn primary",
                href: "./?open=import"
              }, "没跳过去？点这里", -1)),
              createBaseVNode("button", {
                class: "btn",
                type: "button",
                onClick: _cache[11] || (_cache[11] = ($event) => handoffOpen.value = false)
              }, "留在这页")
            ])
          ])
        ])) : createCommentVNode("", true),
        createBaseVNode("input", {
          ref_key: "fileEl",
          ref: fileEl,
          class: "file-el",
          type: "file",
          accept: "image/*",
          onChange: onImageFile
        }, null, 544),
        createBaseVNode("input", {
          ref_key: "batchFileEl",
          ref: batchFileEl,
          class: "file-el",
          type: "file",
          accept: "image/*",
          multiple: "",
          onChange: onBatchFiles
        }, null, 544),
        createVNode(ImageCropSheet, {
          show: cropOpen.value,
          "onUpdate:show": _cache[13] || (_cache[13] = ($event) => cropOpen.value = $event),
          src: cropSrc.value,
          aspect: IMG_ASPECT,
          onConfirm: onCropConfirm
        }, null, 8, ["show", "src"]),
        toast.value ? (openBlock(), createElementBlock("div", _hoisted_61, toDisplayString(toast.value), 1)) : createCommentVNode("", true)
      ]);
    };
  }
};
const ImportToolApp = /* @__PURE__ */ _export_sfc(_sfc_main, [["__scopeId", "data-v-b30b3261"]]);
const app = createApp(ImportToolApp);
app.component("VarPopup", stdin_default);
app.mount("#bulk");
