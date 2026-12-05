const P=(()=>{const t=new Uint32Array(256);for(let r=0;r<256;r++){let n=r;for(let l=0;l<8;l++)n=n&1?3988292384^n>>>1:n>>>1;t[r]=n>>>0}return t})();function E(t){let r=4294967295;for(let n=0;n<t.length;n++)r=P[(r^t[n])&255]^r>>>8;return(r^4294967295)>>>0}function R(t){const r=new TextEncoder,n=[],l=[];let i=0;const d=new Date,c=(d.getHours()<<11|d.getMinutes()<<5|d.getSeconds()>>1)&65535,g=(d.getFullYear()-1980<<9|d.getMonth()+1<<5|d.getDate())&65535;for(const p of t){const x=r.encode(p.name),e=p.data,o=E(e),f=new Uint8Array(30+x.length),a=new DataView(f.buffer);a.setUint32(0,67324752,!0),a.setUint16(4,20,!0),a.setUint16(6,2048,!0),a.setUint16(8,0,!0),a.setUint16(10,c,!0),a.setUint16(12,g,!0),a.setUint32(14,o,!0),a.setUint32(18,e.length,!0),a.setUint32(22,e.length,!0),a.setUint16(26,x.length,!0),a.setUint16(28,0,!0),f.set(x,30),n.push(f,e);const m=new Uint8Array(46+x.length),s=new DataView(m.buffer);s.setUint32(0,33639248,!0),s.setUint16(4,20,!0),s.setUint16(6,20,!0),s.setUint16(8,2048,!0),s.setUint16(10,0,!0),s.setUint16(12,c,!0),s.setUint16(14,g,!0),s.setUint32(16,o,!0),s.setUint32(20,e.length,!0),s.setUint32(24,e.length,!0),s.setUint16(28,x.length,!0),s.setUint16(30,0,!0),s.setUint16(32,0,!0),s.setUint16(34,0,!0),s.setUint16(36,0,!0),s.setUint32(38,0,!0),s.setUint32(42,i,!0),m.set(x,46),l.push(m),i+=f.length+e.length}const u=l.reduce((p,x)=>p+x.length,0),y=new Uint8Array(22),h=new DataView(y.buffer);h.setUint32(0,101010256,!0),h.setUint16(8,t.length,!0),h.setUint16(10,t.length,!0),h.setUint32(12,u,!0),h.setUint32(16,i,!0);const w=i+u+y.length,F=new Uint8Array(w);let I=0;for(const p of n)F.set(p,I),I+=p.length;for(const p of l)F.set(p,I),I+=p.length;return F.set(y,I),F}const B=t=>String(t==null?"":t).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,""),A=t=>{let r=t+1,n="";for(;r>0;){const l=(r-1)%26;n=String.fromCharCode(65+l)+n,r=Math.floor((r-1)/26)}return n},X=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="4"><numFmt numFmtId="164" formatCode="#,##0.00"/><numFmt numFmtId="165" formatCode="#,##0"/><numFmt numFmtId="166" formatCode="0.0%"/><numFmt numFmtId="167" formatCode="&quot;¥&quot;#,##0.00"/></numFmts>
<fonts count="9">
<font><sz val="11"/><name val="等线"/></font>
<font><b/><sz val="16"/><color rgb="FF0B6B62"/><name val="等线"/></font>
<font><sz val="9"/><color rgb="FF7C8A83"/><name val="等线"/></font>
<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="等线"/></font>
<font><b/><sz val="11"/><name val="等线"/></font>
<font><b/><sz val="19"/><color rgb="FF0B2D27"/><name val="等线"/></font>
<font><b/><sz val="12"/><color rgb="FF0A7F74"/><name val="等线"/></font>
<font><sz val="10"/><color rgb="FF03B8A6"/><name val="等线"/></font>
<font><b/><sz val="10"/><color rgb="FF0A7F74"/><name val="等线"/></font>
</fonts>
<fills count="6">
<fill><patternFill patternType="none"/></fill>
<fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FF0B6B62"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFF1FAF7"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFFFF6E9"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFEDF6F1"/><bgColor indexed="64"/></patternFill></fill>
</fills>
<borders count="2">
<border><left/><right/><top/><bottom/><diagonal/></border>
<border><left style="thin"><color rgb="FFDCE2DB"/></left><right style="thin"><color rgb="FFDCE2DB"/></right><top style="thin"><color rgb="FFDCE2DB"/></top><bottom style="thin"><color rgb="FFDCE2DB"/></bottom><diagonal/></border>
</borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="30">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="3" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"/>
<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
<xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
<xf numFmtId="164" fontId="4" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1"/>
<xf numFmtId="0" fontId="4" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1"/>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>
<xf numFmtId="0" fontId="6" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="164" fontId="5" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf>
<xf numFmtId="0" fontId="0" fillId="5" borderId="1" xfId="0" applyFill="1" applyBorder="1"/>
<xf numFmtId="164" fontId="0" fillId="5" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1"/>
<xf numFmtId="165" fontId="0" fillId="5" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1"/>
<xf numFmtId="0" fontId="0" fillId="5" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>
<xf numFmtId="0" fontId="4" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="4" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment wrapText="1" vertical="center"/></xf>
<xf numFmtId="167" fontId="5" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="165" fontId="5" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="7" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="left"/></xf>
<xf numFmtId="0" fontId="7" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left"/></xf>
<xf numFmtId="0" fontId="8" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="left"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="center"/></xf>
<xf numFmtId="0" fontId="4" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf>
<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf>
</cellXfs>
<cellStyles count="1"><cellStyle name="常规" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`,S={normal:0,title:1,note:2,head:3,text:4,money:5,int:6,sumMoney:7,sumText:8,center:9,section:10,kpiValue:11,kpiLabel:12,noteWrap:13,zebraText:14,zebraMoney:15,zebraInt:16,zebraCenter:17,kpiBold:18,noteWarm:19,kpiMoney:20,kpiInt:21,barText:22,zebraBar:23,barPeak:24,wrap:25,sumCenter:26,wrapBorder:27,top:28,moneyTop:29};function j(t){return B(t).replace(/\r\n?/g,`
`).replace(/\n/g,"&#10;")}function M(t,r,n){const l=t.rows||[],i=t.cols||[],d=t.heights||{},c=[],g=[];let u=0;l.forEach((a,m)=>{const s=m+1,T=Number(d[s])||Number(t.rowHeight)||0,C=T>0?` ht="${T}" customHeight="1"`:"",U=[];(a||[]).forEach(($,N)=>{if(N+1>u&&(u=N+1),$==null||$==="")return;const v=typeof $=="object"?$:{v:$},b=v.v;if(b==null||b==="")return;const D=typeof b=="number"&&Number.isFinite(b),z=v.s!==void 0?v.s:D?S.money:S.text,k=A(N)+s;D?U.push(`<c r="${k}" s="${z}"><v>${b}</v></c>`):U.push(`<c r="${k}" s="${z}" t="s"><v>${n.add(String(b))}</v></c>`),v.merge&&v.merge>1&&c.push(`${k}:${A(N+v.merge-1)}${s}`)}),U.length&&g.push(`<row r="${s}"${C}>${U.join("")}</row>`)});const y=i.length?"<cols>"+i.map((a,m)=>`<col min="${m+1}" max="${m+1}" width="${a}" customWidth="1"/>`).join("")+"</cols>":"",h=Number(t.freeze)||0,w=t.grid===!1?' showGridLines="0"':"",F=h>0?`<sheetViews><sheetView workbookViewId="0"${w}><pane ySplit="${h}" topLeftCell="A${h+1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`:`<sheetViews><sheetView workbookViewId="0"${w}/></sheetViews>`,I=t.filter&&u>1&&l.length>1?`<autoFilter ref="A1:${A(u-1)}${l.length}"/>`:"",p=c.length?`<mergeCells count="${c.length}">${c.map(a=>`<mergeCell ref="${a}"/>`).join("")}</mergeCells>`:"",x=(t.bars||[]).map((a,m)=>{const s=Number(a.from)||2,T=Number(a.to)||s,C=a.color||"FF03B8A6";return`<conditionalFormatting sqref="${a.col}${s}:${a.col}${T}"><cfRule type="dataBar" priority="${m+1}"><dataBar><cfvo type="min"/><cfvo type="max"/><color rgb="${C}"/></dataBar></cfRule></conditionalFormatting>`}).join(""),e=t.color||t.print!==!1?"<sheetPr>"+(t.color?`<tabColor rgb="${t.color}"/>`:"")+(t.print!==!1?'<pageSetUpPr fitToPage="1"/>':"")+"</sheetPr>":"",o=t.print===!1?"":`<printOptions horizontalCentered="1"/><pageMargins left="0.35" right="0.35" top="0.45" bottom="0.45" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="${Number(t.fitHeight)||0}"/>`,f=r?`<drawing r:id="${r}"/>`:"";return`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${e}${F}${y}<sheetData>${g.join("")}</sheetData>${I}${p}${x}${o}${f}</worksheet>`}function V(t){return`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${t.map((n,l)=>{const i=Math.round((Number(n.width)||120)*9525),d=Math.round((Number(n.height)||80)*9525),c=Math.max(0,Number(n.col)||0),g=Math.max(0,Number(n.row)||0);return`<xdr:oneCellAnchor><xdr:from><xdr:col>${c}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${g}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:ext cx="${i}" cy="${d}"/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="${l+2}" name="${B(n.name||"示例图"+(l+1))}"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="rId${l+1}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${i}" cy="${d}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor>`}).join("")}</xdr:wsDr>`}function _(t){return`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${t.map((r,n)=>`<Relationship Id="rId${n+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${r._mediaName}"/>`).join(`
`)}
</Relationships>`}function O(t){return`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing${t}.xml"/>
</Relationships>`}function L(t){const r=(t||[]).filter(e=>e&&e.rows&&e.rows.length),n=new TextEncoder,l=[],i={list:[],map:new Map,cells:0,add(e){let o=this.map.get(e);return o===void 0&&(o=this.list.length,this.list.push(e),this.map.set(e,o)),this.cells++,o}},d=[];let c=0;r.forEach((e,o)=>{const f=(e.images||[]).filter(m=>m&&m.data&&m.data.length);if(!f.length)return;const a=c+1;f.forEach((m,s)=>{m._mediaName="image"+(a+s)+".png"}),c+=f.length,d.push({sheetNo:o+1,images:f})});const g=d.map(e=>`<Override PartName="/xl/drawings/drawing${e.sheetNo}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`).join(`
`),u=r.map((e,o)=>{const f=d.find(a=>a.sheetNo===o+1);return n.encode(M(e,f?"rId1":"",i))}),y=i.list.length?`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${i.cells}" uniqueCount="${i.list.length}">${i.list.map(e=>`<si><t xml:space="preserve">${j(e)}</t></si>`).join("")}</sst>`:"",h=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>${d.length?`
<Default Extension="png" ContentType="image/png"/>`:""}
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
${r.map((e,o)=>`<Override PartName="/xl/worksheets/sheet${o+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join(`
`)}
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${i.list.length?`
<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>`:""}${g?`
`+g:""}
</Types>`,w=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`,F=r.map((e,o)=>e.printTitles?{i:o,s:e}:null).filter(Boolean),I=F.length?"<definedNames>"+F.map(({i:e,s:o})=>`<definedName name="_xlnm.Print_Titles" localSheetId="${e}">'${B((o.name||"Sheet").slice(0,31))}'!$${o.printTitles}:$${o.printTitles}</definedName>`).join("")+"</definedNames>":"",p=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets>${r.map((e,o)=>`<sheet name="${B((e.name||"Sheet"+(o+1)).slice(0,31))}" sheetId="${o+1}" r:id="rId${o+1}"/>`).join("")}</sheets>${I}
</workbook>`,x=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${r.map((e,o)=>`<Relationship Id="rId${o+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${o+1}.xml"/>`).join(`
`)}
<Relationship Id="rId${r.length+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>${i.list.length?`
<Relationship Id="rId${r.length+2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>`:""}
</Relationships>`;return l.push({name:"[Content_Types].xml",data:n.encode(h)}),l.push({name:"_rels/.rels",data:n.encode(w)}),l.push({name:"xl/workbook.xml",data:n.encode(p)}),l.push({name:"xl/_rels/workbook.xml.rels",data:n.encode(x)}),l.push({name:"xl/styles.xml",data:n.encode(X)}),i.list.length&&l.push({name:"xl/sharedStrings.xml",data:n.encode(y)}),u.forEach((e,o)=>{l.push({name:`xl/worksheets/sheet${o+1}.xml`,data:e})}),d.forEach(e=>{l.push({name:`xl/drawings/drawing${e.sheetNo}.xml`,data:n.encode(V(e.images))}),l.push({name:`xl/drawings/_rels/drawing${e.sheetNo}.xml.rels`,data:n.encode(_(e.images))}),l.push({name:`xl/worksheets/_rels/sheet${e.sheetNo}.xml.rels`,data:n.encode(O(e.sheetNo))}),e.images.forEach(o=>{l.push({name:`xl/media/${o._mediaName}`,data:o.data})})}),R(l)}export{S,L as b};
