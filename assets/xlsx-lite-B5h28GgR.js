const S=(()=>{const e=new Uint32Array(256);for(let r=0;r<256;r++){let t=r;for(let l=0;l<8;l++)t=t&1?3988292384^t>>>1:t>>>1;e[r]=t>>>0}return e})();function E(e){let r=4294967295;for(let t=0;t<e.length;t++)r=S[(r^e[t])&255]^r>>>8;return(r^4294967295)>>>0}function P(e){const r=new TextEncoder,t=[],l=[];let p=0;const d=new Date,h=(d.getHours()<<11|d.getMinutes()<<5|d.getSeconds()>>1)&65535,c=(d.getFullYear()-1980<<9|d.getMonth()+1<<5|d.getDate())&65535;for(const n of e){const m=r.encode(n.name),f=n.data,F=E(f),s=new Uint8Array(30+m.length),i=new DataView(s.buffer);i.setUint32(0,67324752,!0),i.setUint16(4,20,!0),i.setUint16(6,2048,!0),i.setUint16(8,0,!0),i.setUint16(10,h,!0),i.setUint16(12,c,!0),i.setUint32(14,F,!0),i.setUint32(18,f.length,!0),i.setUint32(22,f.length,!0),i.setUint16(26,m.length,!0),i.setUint16(28,0,!0),s.set(m,30),t.push(s,f);const x=new Uint8Array(46+m.length),a=new DataView(x.buffer);a.setUint32(0,33639248,!0),a.setUint16(4,20,!0),a.setUint16(6,20,!0),a.setUint16(8,2048,!0),a.setUint16(10,0,!0),a.setUint16(12,h,!0),a.setUint16(14,c,!0),a.setUint32(16,F,!0),a.setUint32(20,f.length,!0),a.setUint32(24,f.length,!0),a.setUint16(28,m.length,!0),a.setUint16(30,0,!0),a.setUint16(32,0,!0),a.setUint16(34,0,!0),a.setUint16(36,0,!0),a.setUint32(38,0,!0),a.setUint32(42,p,!0),x.set(m,46),l.push(x),p+=s.length+f.length}const b=l.reduce((n,m)=>n+m.length,0),g=new Uint8Array(22),u=new DataView(g.buffer);u.setUint32(0,101010256,!0),u.setUint16(8,e.length,!0),u.setUint16(10,e.length,!0),u.setUint32(12,b,!0),u.setUint32(16,p,!0);const v=p+b+g.length,I=new Uint8Array(v);let o=0;for(const n of t)I.set(n,o),o+=n.length;for(const n of l)I.set(n,o),o+=n.length;return I.set(g,o),I}const N=e=>String(e==null?"":e).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,""),k=e=>{let r=e+1,t="";for(;r>0;){const l=(r-1)%26;t=String.fromCharCode(65+l)+t,r=Math.floor((r-1)/26)}return t},R=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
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
</styleSheet>`,z={normal:0,title:1,note:2,head:3,text:4,money:5,int:6,sumMoney:7,sumText:8,center:9,section:10,kpiValue:11,kpiLabel:12,noteWrap:13,zebraText:14,zebraMoney:15,zebraInt:16,zebraCenter:17,kpiBold:18,noteWarm:19,kpiMoney:20,kpiInt:21,barText:22,zebraBar:23,barPeak:24,wrap:25,sumCenter:26,wrapBorder:27,top:28,moneyTop:29};function X(e,r){const t=e.rows||[],l=e.cols||[],p=e.heights||{},d=[],h=[];let c=0;t.forEach((s,i)=>{const x=i+1,a=Number(p[x])||Number(e.rowHeight)||0,B=a>0?` ht="${a}" customHeight="1"`:"",T=[];(s||[]).forEach((w,U)=>{if(U+1>c&&(c=U+1),w==null||w==="")return;const $=typeof w=="object"?w:{v:w},y=$.v;if(y==null||y==="")return;const A=typeof y=="number"&&Number.isFinite(y),D=$.s!==void 0?$.s:A?z.money:z.text,C=k(U)+x;A?T.push(`<c r="${C}" s="${D}"><v>${y}</v></c>`):T.push(`<c r="${C}" s="${D}" t="inlineStr"><is><t xml:space="preserve">${N(y)}</t></is></c>`),$.merge&&$.merge>1&&d.push(`${C}:${k(U+$.merge-1)}${x}`)}),T.length&&h.push(`<row r="${x}"${B}>${T.join("")}</row>`)});const b=l.length?"<cols>"+l.map((s,i)=>`<col min="${i+1}" max="${i+1}" width="${s}" customWidth="1"/>`).join("")+"</cols>":"",g=Number(e.freeze)||0,u=e.grid===!1?' showGridLines="0"':"",v=g>0?`<sheetViews><sheetView workbookViewId="0"${u}><pane ySplit="${g}" topLeftCell="A${g+1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`:`<sheetViews><sheetView workbookViewId="0"${u}/></sheetViews>`,I=e.filter&&c>1&&t.length>1?`<autoFilter ref="A1:${k(c-1)}${t.length}"/>`:"",o=d.length?`<mergeCells count="${d.length}">${d.map(s=>`<mergeCell ref="${s}"/>`).join("")}</mergeCells>`:"",n=(e.bars||[]).map((s,i)=>{const x=Number(s.from)||2,a=Number(s.to)||x,B=s.color||"FF03B8A6";return`<conditionalFormatting sqref="${s.col}${x}:${s.col}${a}"><cfRule type="dataBar" priority="${i+1}"><dataBar><cfvo type="min"/><cfvo type="max"/><color rgb="${B}"/></dataBar></cfRule></conditionalFormatting>`}).join(""),m=e.color||e.print!==!1?"<sheetPr>"+(e.color?`<tabColor rgb="${e.color}"/>`:"")+(e.print!==!1?'<pageSetUpPr fitToPage="1"/>':"")+"</sheetPr>":"",f=e.print===!1?"":`<printOptions horizontalCentered="1"/><pageMargins left="0.35" right="0.35" top="0.45" bottom="0.45" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="${Number(e.fitHeight)||0}"/>`,F=r?`<drawing r:id="${r}"/>`:"";return`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${m}${v}${b}<sheetData>${h.join("")}</sheetData>${I}${o}${n}${f}${F}</worksheet>`}function j(e){return`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${e.map((t,l)=>{const p=Math.round((Number(t.width)||120)*9525),d=Math.round((Number(t.height)||80)*9525),h=Math.max(0,Number(t.col)||0),c=Math.max(0,Number(t.row)||0);return`<xdr:oneCellAnchor><xdr:from><xdr:col>${h}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${c}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:ext cx="${p}" cy="${d}"/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="${l+2}" name="${N(t.name||"示例图"+(l+1))}"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="rId${l+1}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${p}" cy="${d}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor>`}).join("")}</xdr:wsDr>`}function V(e){return`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${e.map((r,t)=>`<Relationship Id="rId${t+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${r._mediaName}"/>`).join(`
`)}
</Relationships>`}function M(e){return`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing${e}.xml"/>
</Relationships>`}function _(e){const r=(e||[]).filter(o=>o&&o.rows&&o.rows.length),t=new TextEncoder,l=[],p=[];let d=0;r.forEach((o,n)=>{const m=(o.images||[]).filter(F=>F&&F.data&&F.data.length);if(!m.length)return;const f=d+1;m.forEach((F,s)=>{F._mediaName="image"+(f+s)+".png"}),d+=m.length,p.push({sheetNo:n+1,images:m})});const h=p.map(o=>`<Override PartName="/xl/drawings/drawing${o.sheetNo}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`).join(`
`),c=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>${p.length?`
<Default Extension="png" ContentType="image/png"/>`:""}
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
${r.map((o,n)=>`<Override PartName="/xl/worksheets/sheet${n+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join(`
`)}
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${h?`
`+h:""}
</Types>`,b=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`,g=r.map((o,n)=>o.printTitles?{i:n,s:o}:null).filter(Boolean),u=g.length?"<definedNames>"+g.map(({i:o,s:n})=>`<definedName name="_xlnm.Print_Titles" localSheetId="${o}">'${N((n.name||"Sheet").slice(0,31))}'!$${n.printTitles}:$${n.printTitles}</definedName>`).join("")+"</definedNames>":"",v=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets>${r.map((o,n)=>`<sheet name="${N((o.name||"Sheet"+(n+1)).slice(0,31))}" sheetId="${n+1}" r:id="rId${n+1}"/>`).join("")}</sheets>${u}
</workbook>`,I=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${r.map((o,n)=>`<Relationship Id="rId${n+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${n+1}.xml"/>`).join(`
`)}
<Relationship Id="rId${r.length+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;return l.push({name:"[Content_Types].xml",data:t.encode(c)}),l.push({name:"_rels/.rels",data:t.encode(b)}),l.push({name:"xl/workbook.xml",data:t.encode(v)}),l.push({name:"xl/_rels/workbook.xml.rels",data:t.encode(I)}),l.push({name:"xl/styles.xml",data:t.encode(R)}),r.forEach((o,n)=>{const m=p.find(f=>f.sheetNo===n+1);l.push({name:`xl/worksheets/sheet${n+1}.xml`,data:t.encode(X(o,m?"rId1":""))})}),p.forEach(o=>{l.push({name:`xl/drawings/drawing${o.sheetNo}.xml`,data:t.encode(j(o.images))}),l.push({name:`xl/drawings/_rels/drawing${o.sheetNo}.xml.rels`,data:t.encode(V(o.images))}),l.push({name:`xl/worksheets/_rels/sheet${o.sheetNo}.xml.rels`,data:t.encode(M(o.sheetNo))}),o.images.forEach(n=>{l.push({name:`xl/media/${n._mediaName}`,data:n.data})})}),P(l)}export{z as S,_ as b};
