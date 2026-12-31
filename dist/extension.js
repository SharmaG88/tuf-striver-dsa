"use strict";var jr=Object.create;var Pe=Object.defineProperty;var Or=Object.getOwnPropertyDescriptor;var Hr=Object.getOwnPropertyNames;var Br=Object.getPrototypeOf,Gr=Object.prototype.hasOwnProperty;var z=(s,e)=>()=>(e||s((e={exports:{}}).exports,e),e.exports),zr=(s,e)=>{for(var t in e)Pe(s,t,{get:e[t],enumerable:!0})},_t=(s,e,t,r)=>{if(e&&typeof e=="object"||typeof e=="function")for(let n of Hr(e))!Gr.call(s,n)&&n!==t&&Pe(s,n,{get:()=>e[n],enumerable:!(r=Or(e,n))||r.enumerable});return s};var k=(s,e,t)=>(t=s!=null?jr(Br(s)):{},_t(e||!s||!s.__esModule?Pe(t,"default",{value:s,enumerable:!0}):t,s)),Wr=s=>_t(Pe({},"__esModule",{value:!0}),s);var Ae=z((ea,Ht)=>{"use strict";var qr="&!//!&",Jr={cpp:"cpp",java:"java",python3:"python",python:"python",javascript:"javascript",c:"c",csharp:"csharp"},Vr=["c","cpp","java","python3","csharp","javascript"],Qr={c:"C",cpp:"C++ (17)",java:"Java (21)",python3:"Python3",csharp:"C#",javascript:"JavaScript"};function Kr(s){return String(s||"").replace(/&nbsp;/gi," ").replace(/&lt;/gi,"<").replace(/&gt;/gi,">").replace(/&le;/gi,"\u2264").replace(/&ge;/gi,"\u2265").replace(/&quot;/gi,'"').replace(/&#39;|&apos;/gi,"'").replace(/&rarr;/gi,"->").replace(/&ndash;|&mdash;/gi,"-").replace(/&#(\d+);/g,(e,t)=>{try{return String.fromCodePoint(Number(t))}catch{return""}}).replace(/&#x([0-9a-f]+);/gi,(e,t)=>{try{return String.fromCodePoint(parseInt(t,16))}catch{return""}}).replace(/&amp;/gi,"&")}function et(s){return Kr(String(s||"").replace(/<img[^>]*>/gi,"").replace(/<sup>\s*([^<]*)\s*<\/sup>/gi,"^$1").replace(/<br\s*\/?>/gi,`
`).replace(/<\/(p|div|li|pre|h\d)>/gi,`
`).replace(/<[^>]+>/g,"")).replace(/\u00a0/g," ").replace(/\r\n/g,`
`).replace(/[ \t]+\n/g,`
`).replace(/\n{3,}/g,`

`).trim()}function Rt(s){let e=String(s||""),t=[],r=/<pre[^>]*>([\s\S]*?)<\/pre>/gi,n;for(;(n=r.exec(e))!==null;)t.push(et(n[1]));let i=[],o=l=>`(?:^|\\n)[ \\t]*${l}[ \\t]*:?[ \\t]*`,a=new RegExp(`${o("Input")}([\\s\\S]*?)${o("Output")}([\\s\\S]*?)(?:${o("Explanation")}([\\s\\S]*?))?(?=${o("Input")}|\\n[ \\t]*Example[ \\t]*\\d|$)`,"gi");for(let l of t){if(!/\bInput\b/i.test(l)||!/\bOutput\b/i.test(l))continue;a.lastIndex=0;let c;for(;(c=a.exec(l))!==null;){let u=(c[1]||"").trim().replace(/^:\s*/,""),d=(c[2]||"").trim().replace(/^:\s*/,"");if(!(!d||u.length>4e3||d.length>4e3)){if(i.push({input:u,output:d,explanation:(c[3]||"").trim().replace(/^:\s*/,"")||void 0}),i.length>=10)return i;c.index===a.lastIndex&&(a.lastIndex+=1)}}}return i}function Ye(s){return String(s||"").replace(/=/g,"").replace(/\[\s*\]/g,"").replace(/[^A-Za-z0-9_]/g,"").toLowerCase()}function Yr(s){let e=String(s||"").replace(/\r\n/g,`
`).trim(),t=[],r=[],n=0,i="";for(let o=0;o<e.length;o+=1){let a=e[o];if(i){a==="\\"?o+=1:a===i&&(i="");continue}if(a==='"'){i=a;continue}if(a==="["||a==="("||a==="{"){n+=1;continue}if(a==="]"||a===")"||a==="}"){n=Math.max(0,n-1);continue}if(n!==0||!(o===0||/[\s,;]/.test(e[o-1])))continue;let c=/^([A-Za-z_][\w.]*(?:\s*\[\s*\])*)\s*=(?!=)\s*/.exec(e.slice(o));c&&(r.push({index:o,name:c[1],valueStart:o+c[0].length}),o+=c[0].length-1)}for(let o=0;o<r.length;o+=1){let a=o+1<r.length?r[o+1].index:e.length,l=e.slice(r[o].valueStart,a).trim().replace(/[,;]\s*$/,"").trim();t.push({name:r[o].name,value:l})}return t}function Ee(s){let e=String(s??"").trim();return e.length>=2&&(e.startsWith('"')&&e.endsWith('"')||e.startsWith("'")&&e.endsWith("'"))?e.slice(1,-1):e}function me(s){return/2D|MATRIX|GRID/i.test(s||"")}function Ze(s){let e=String(s||"").toUpperCase();return/_NEW$/.test(e)||me(e)?!1:/ARRAY|LIST|TREE|NODE|VECTOR|STACK|QUEUE/.test(e)}function Xe(s){let e=String(s??"").trim();return/^\{[\s\S]*\}$/.test(e)&&!/:/.test(e)?e.replace(/\{/g,"[").replace(/\}/g,"]"):e}function Zr(s,e){let t=String(e||"").toUpperCase(),r=me(t)||Ze(t)?Xe(s):String(s??"").trim();return t?me(t)?/^\[\s*\[/.test(r)||r.includes(`
`)||!/^\[/.test(r):/^(INTEGER|LONG|INT)$/.test(t)?/^[+-]?\d+$/.test(r):/^(FLOAT|DOUBLE)$/.test(t)?/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(r):Ze(t)?!/^\[\s*\[/.test(r):!0:!0}function Ft(s,e){let t=e?.names||[],r=e?.datatypes||[];if(t.length===0)return null;let n=String(s||"").trim(),i=Yr(n),o=null;if(i.length>=t.length){let a=new Map;for(let c of i){let u=Ye(c.name);a.has(u)||a.set(u,c.value)}let l=t.map(Ye);l.every(c=>c&&a.has(c))?o=l.map(c=>a.get(c)):i.length===t.length&&(o=i.map(c=>c.value))}else i.length===0&&t.length===1&&n&&(o=[n]);return!o||(o=o.map((a,l)=>/STRING|CHAR/i.test(r[l]||"")&&!/ARRAY|2D|LIST/i.test(r[l]||"")?Ee(a):String(a).trim()),!o.every((a,l)=>Zr(a,r[l])))?null:o}function Xr(s){let e=String(s||"").trim();if(!/^\[\s*\[[\s\S]*\]\s*\]$/.test(e))return null;let t=[],r=0,n=-1;for(let i=0;i<e.length;i++)if(e[i]==="["){if(r+=1,r===2)n=i+1;else if(r>2)return null}else if(e[i]==="]"){if(r===2&&n>=0){let o=e.slice(n,i).trim();t.push(o?o.split(",").map(a=>Ee(a)):[])}r-=1}return t}function Dt(s,e,t){let r=String(s??"").replace(/\r\n/g,`
`).trim();if(me(e)){if(r=Xe(r),t){let n=Xr(r);if(n)return n.map(i=>i.join(t==="rows-joined"?"":" ")).join(`
`)}return r}return Ze(e)?(r=Xe(r),(/^\[[^\[\]]*\]$/.test(r)||/->/.test(r))&&(r=r.replace(/^\[|\]$/g,"").replace(/->/g," ").split(",").map(i=>Ee(i)).join(" ").replace(/\s+/g," ").trim()),r):/^(STRING|CHAR|CHARACTER)$/i.test(e||"")?Ee(r):r}function jt(s,e){let t=e?.datatypes||[],r=e?.rowStyles||[];return(s||[]).map((n,i)=>Dt(n,t[i],r[i])).join(`
`)}function Ie(s){return s==null||s===""?[]:String(s).split(qr)}function Ot(s){let e=String(s||"").trim().toLowerCase();return e==="school"?"School":e==="basic"?"Basic":e==="medium"?"Medium":e==="hard"?"Hard":"Easy"}function en(s,e,t,r){let n=s?.extra||{},i=n.initial_user_func||{},o=n.problem_languages||{},a={},l={},c=[],u=[...new Set([...Vr.filter(T=>i[T]||o[T]),...Object.keys(i)])];for(let T of u){let U=Jr[T],te=i[T];!U||!te||(te.user_code&&(a[U]=te.user_code),te.initial_code&&(l[U]=te.initial_code),c.push({id:U,label:o[T]||Qr[T]||T}))}let d=s?.input_format||n.input_format||{},f=Ie(d.arguments).map(T=>T.trim()),p=Ie(d.datatype).map(T=>T.trim()),m=p.length?{labels:p.map((T,U)=>(f[U]||`arg${U+1}`).replace(/\s*=\s*$/,"").trim()||`arg${U+1}`),names:p.map((T,U)=>Ye(f[U]||`arg${U+1}`)),datatypes:p}:void 0,v=s?.multiple_testcase===void 0?!0:!!s.multiple_testcase,g=String(s?.problem_question||""),C=Ie(s?.test_cases);if(m&&C.length===p.length){let T=p.map((U,te)=>{let Ke=String(C[te]??"").trim();return!me(U)||!Ke||/^\[/.test(Ke)?null:/[ \t]/.test(Ke)?"rows":"rows-joined"});T.some(Boolean)&&(m.rowStyles=T)}let P=Ie(n.input),H=C.length?{args:m&&P.length===m.datatypes.length?P.map(T=>T.trim()):void 0,stdin:C.join(`
`)}:void 0,pe=Rt(g).map(T=>{let U=m?Ft(T.input,m):null;return{input:T.input,output:T.output,explanation:T.explanation,args:U||void 0,stdin:U?jt(U,m):void 0}}),M=et(g),Dr=(()=>{let T=M.search(/\bConstraints?\s*:/i);if(!(T<0))return M.slice(T).replace(/^Constraints?\s*:\s*/i,"").split(/\n\s*\n|\bExpected Time Complexity\b|\bCompany Tags\b/i)[0].trim()||void 0})();return{id:e,title:String(s?.problem_name||e),url:t||`https://www.geeksforgeeks.org/problems/${e}/1`,difficulty:Ot(s?.difficulty||s?.problem_level_text),tags:Array.isArray(s?.tags?.topic_tags)?s.tags.topic_tags.map(T=>String(T).trim()).filter(Boolean):[],companyTags:Array.isArray(s?.tags?.company_tags)?s.tags.company_tags.map(T=>String(T).trim()).filter(Boolean):[],descriptionHtml:r?r(g):g,constraints:s?.constraints_display||Dr,expectedTimeComplexity:s?.expected_time_complexity?`Time: ${s.expected_time_complexity}`:void 0,expectedAuxiliarySpace:s?.expected_auxiliary_space?`Space: ${s.expected_auxiliary_space}`:void 0,samples:pe,defaultCase:H,inputFormat:m,multipleTestcase:v,customInputFormatHtml:s?.custom_input_format?r?r(s.custom_input_format):s.custom_input_format:void 0,languages:c,starterCode:a,testHarness:Object.keys(l).length?l:void 0,accuracy:s?.accuracy||void 0,apiVersion:3,fetchedAt:Date.now()}}Ht.exports={API_DETAIL_VERSION:3,buildDetailFromApiResult:en,parseExamples:Rt,parseDisplayInput:Ft,valueToStdin:Dt,argsToStdin:jt,htmlToText:et,mapDifficulty:Ot}});var rt=z((ta,Kt)=>{"use strict";var tn=require("node:fs"),sn=require("node:https"),rn=require("node:path"),{API_DETAIL_VERSION:nn,buildDetailFromApiResult:on}=Ae();function J(s,e={},t=null){return new Promise((r,n)=>{let i=sn.request(s,{method:e.method||"GET",headers:{"User-Agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) TUF-Striver-DSA/1.0",Accept:"application/json, text/plain, */*",...e.headers||{}},timeout:e.timeout||15e3},o=>{let a=[];o.on("data",l=>a.push(l)),o.on("end",()=>{let l=Buffer.concat(a).toString("utf8");r({status:o.statusCode||0,text:l})})});i.on("timeout",()=>{i.destroy(new Error(`Request timed out after ${e.timeout||15e3}ms`))}),i.on("error",n),t&&i.write(t),i.end()})}function Q(s){if(!s||typeof s!="string")return{platform:"other",slug:""};try{let e=new URL(s),t=e.hostname.toLowerCase(),r=e.pathname.split("/").filter(Boolean);if(t.includes("leetcode.com")){let n=r.indexOf("problems");return{platform:"leetcode",slug:n>=0&&r[n+1]?r[n+1]:r[0]||""}}if(t.includes("geeksforgeeks.org")){let n=r.indexOf("problems");return{platform:"gfg",slug:n>=0&&r[n+1]?r[n+1]:r[0]||""}}if(t.includes("naukri.com")||t.includes("codingninjas.com"))return{platform:"codingninjas",slug:r[r.length-1]||""};if(t.includes("takeuforward.org"))return{platform:"takeuforward",slug:r[r.length-1]||""};if(t.includes("cses.fi")){let n=r.indexOf("task");return{platform:"cses",slug:n>=0&&r[n+1]?r[n+1]:r[r.length-1]||""}}if(t.includes("codeforces.com"))return{platform:"codeforces",slug:r.slice(-2).join("-")||""}}catch{return{platform:"other",slug:""}}return{platform:"other",slug:""}}function K(s){return s?s.replace(/<pre[^>]*>/gi,"\n```\n").replace(/<\/pre>/gi,"\n```\n").replace(/<br\s*\/?>/gi,`
`).replace(/<\/p>/gi,`

`).replace(/<li[^>]*>/gi,`
- `).replace(/<[^>]+>/g,"").replace(/&nbsp;/g," ").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&amp;/g,"&").replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/\n{3,}/g,`

`).trim():""}function an(s,e){let t=[],r=Array.isArray(s)?s:[],n=[];if(e){let i=/<strong>Output:<\/strong>\s*(?:<(?:span|code)[^>]*>)?([^<\n]+)/gi,o;for(;(o=i.exec(e))!==null;)n.push(K(o[1]).trim())}return r.forEach((i,o)=>{t.push({input:String(i||"").trim(),output:n[o]||""})}),t}function cn(s){try{let e=JSON.parse(s);return e&&typeof e=="object"&&!Array.isArray(e)?e:null}catch{return null}}async function Wt(s,e=void 0){let r=JSON.stringify({query:`
    query questionData($titleSlug: String!) {
      question(titleSlug: $titleSlug) {
        questionId
        questionFrontendId
        title
        titleSlug
        difficulty
        content
        exampleTestcaseList
        metaData
        topicTags {
          name
          slug
        }
        codeSnippets {
          lang
          langSlug
          code
        }
      }
    }
  `,variables:{titleSlug:s}}),n=await J("https://leetcode.com/graphql",{method:"POST",timeout:e,headers:{"Content-Type":"application/json",Referer:`https://leetcode.com/problems/${s}/`}},r);if(n.status<200||n.status>=300)throw new Error(`LeetCode HTTP ${n.status}`);let i=JSON.parse(n.text),o=i&&i.data&&i.data.question;if(!o)throw new Error("LeetCode question not found");let a={};if(Array.isArray(o.codeSnippets)){for(let c of o.codeSnippets)if(c&&c.langSlug&&c.code){let u=c.langSlug==="python3"?"python":c.langSlug;a[u]||(a[u]=c.code)}}let l=Array.isArray(o.topicTags)?o.topicTags.map(c=>String(c.name||"").trim()).filter(Boolean):[];return{platform:"leetcode",questionId:o.questionId?String(o.questionId):"",frontendQuestionId:o.questionFrontendId?String(o.questionFrontendId):"",slug:s,title:o.title,difficulty:o.difficulty,topicTags:l,statementHtml:o.content||"",statementText:K(o.content||""),samples:an(o.exampleTestcaseList,o.content),metaData:cn(o.metaData),snippets:a,initialCode:null}}async function ln(s,e=15){let r=JSON.stringify({query:`
    query problemsetQuestionList($categorySlug: String, $limit: Int, $skip: Int, $filters: QuestionListFilterInput) {
      problemsetQuestionList: questionList(
        categorySlug: $categorySlug
        limit: $limit
        skip: $skip
        filters: $filters
      ) {
        questions: data {
          questionId
          frontendQuestionId: questionFrontendId
          title
          titleSlug
          difficulty
          isPaidOnly
          topicTags {
            name
            slug
          }
        }
      }
    }
  `,variables:{categorySlug:"",limit:e,skip:0,filters:s?{searchKeywords:String(s).trim()}:{}}}),n=await J("https://leetcode.com/graphql",{method:"POST",headers:{"Content-Type":"application/json",Referer:"https://leetcode.com/problemset/"}},r);if(n.status<200||n.status>=300)throw new Error(`LeetCode search HTTP ${n.status}`);let o=JSON.parse(n.text)?.data?.problemsetQuestionList?.questions;return Array.isArray(o)?o.map(a=>({questionId:String(a.questionId||""),frontendQuestionId:String(a.frontendQuestionId||""),title:String(a.title||""),titleSlug:String(a.titleSlug||""),difficulty:String(a.difficulty||"Medium"),isPaidOnly:!!a.isPaidOnly,topicTags:Array.isArray(a.topicTags)?a.topicTags.map(l=>String(l.name||"").trim()).filter(Boolean):[]})):[]}var un=rn.join(__dirname,"..","data","gfgCatalog.json"),dn=new Set(["a","an","and","by","for","from","in","is","of","on","or","the","to","with"]),tt=null;function ge(s){return String(s||"").toLowerCase().replace(/['\u2019`]/g,"").split(/[^a-z0-9]+/).filter(Boolean)}function fn(){return tt||(tt=JSON.parse(tn.readFileSync(un,"utf8")).map(([s,e,t,r,n])=>{let i=ge(e);return{problem:{slug:s,title:e,difficulty:t||"Medium",accuracy:r||"",url:`https://www.geeksforgeeks.org/problems/${s}/1`,topicTags:n||[]},titleWords:i,name:i.join(" "),nameWords:[...i,...ge(s)],tagWords:ge((n||[]).join(" "))}})),tt}async function pn(s,e=15){let t=[...new Set(ge(s))];if(!t.length)return[];let r=ge(s).join(" "),n=t.filter(c=>!dn.has(c)),i=n.length?n:t,o=c=>c.length>3?c.replace(/s$/,""):c,a=(c,u)=>c.some(d=>d===u||u.length>2&&d.startsWith(o(u))),l=[];for(let c of fn())if(c.name===r)l.push({item:c,tier:0,score:0});else if(t.every(u=>a(c.titleWords,u))){let u=` ${c.name} `.includes(` ${r} `),d=t.filter(f=>c.titleWords.includes(f)).length;l.push({item:c,tier:1,score:(u?1e3:0)+d*100-c.titleWords.length})}else{let u=0;for(let d of i)a(c.nameWords,d)?u+=2:c.tagWords.includes(d)&&(u+=1);u&&l.push({item:c,tier:2,score:u})}return l.sort((c,u)=>c.tier-u.tier||u.score-c.score||c.item.titleWords.length-u.item.titleWords.length),l.slice(0,e).map(({item:c})=>({...c.problem,topicTags:[...c.problem.topicTags]}))}var st=null,Bt=0;async function mn(s,e=15){if(!st||Date.now()-Bt>720*60*1e3){let o=await J("https://codeforces.com/api/problemset.problems",{timeout:15e3});if(o.status<200||o.status>=300)throw new Error(`Codeforces API HTTP ${o.status}`);let l=JSON.parse(o.text)?.result?.problems;if(!Array.isArray(l))throw new Error("Unexpected Codeforces API response");st=l,Bt=Date.now()}let t=String(s||"").trim(),r=/^(\d+)\s*([a-z]\d?)$/i.exec(t),n=t.toLowerCase().split(/\s+/).filter(Boolean),i=[];for(let o of st){let a=`${o.contestId}${String(o.index||"").toUpperCase()}`;if(r&&Number(r[1])===o.contestId&&String(o.index||"").toUpperCase()===r[2].toUpperCase()){i.push({score:1e3,p:o});continue}let l=`${a} ${o.name||""} ${(o.tags||[]).join(" ")}`.toLowerCase();if(n.length===0)continue;let c=0;for(let u of n)l.includes(u)&&(c+=1);if(c>0){let u=String(o.name||"").toLowerCase()===t.toLowerCase()?50:0;i.push({score:u+c,p:o})}}return i.sort((o,a)=>a.score-o.score||(o.p.rating||9999)-(a.p.rating||9999)),i.slice(0,e).map(({p:o})=>({contestId:o.contestId,index:String(o.index||"").toUpperCase(),title:String(o.name||""),rating:o.rating||null,tags:Array.isArray(o.tags)?o.tags:[],url:`https://codeforces.com/problemset/problem/${o.contestId}/${String(o.index||"").toUpperCase()}`}))}async function Me(s){let e=await J(`https://practiceapi.geeksforgeeks.org/api/vr/problems/${encodeURIComponent(s)}/`,{headers:{Referer:"https://www.geeksforgeeks.org/"}});if(e.status<200||e.status>=300)throw new Error(`GeeksforGeeks HTTP ${e.status}`);let t=JSON.parse(e.text),r=t&&(t.results||t)||{};if(!r.problem_question&&!r.extra)throw new Error("GeeksforGeeks API returned empty problem data");let n=on(r,s);return{platform:"gfg",slug:s,title:n.title,difficulty:n.difficulty,topicTags:n.tags,statementHtml:n.descriptionHtml,statementText:K(n.descriptionHtml),samples:n.samples.map(i=>({input:i.stdin??"",output:i.output,display:i.input,...i.args?{args:i.args}:{}})),snippets:n.starterCode,initialCode:n.testHarness||null,inputFormat:n.inputFormat,multipleTestcase:n.multipleTestcase,defaultCase:n.defaultCase,languages:n.languages,detailVersion:n.apiVersion}}function Gt(s){return s.platform==="gfg"&&s.detailVersion!==nn}function gn(s){return s.platform==="leetcode"&&s.metaData===void 0}function I(s){return String(s||"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}var qt=4;function hn(s,e){if(e<0)return"";let t=/<\/?div\b[^>]*>/gi;t.lastIndex=e;let r=0,n;for(;(n=t.exec(s))!==null;)if(n[0].startsWith("</")){if(r-=1,r<=0)return s.slice(e,t.lastIndex)}else r+=1;return s.slice(e)}function zt(s){return String(s||"").replace(/<script[\s\S]*?<\/script>/gi,"").replace(/<style[\s\S]*?<\/style>/gi,"").replace(/<svg[\s\S]*?<\/svg>/gi,"").replace(/<button[\s\S]*?<\/button>/gi,"").replace(/<nav[\s\S]*?<\/nav>/gi,"").replace(/<div[^>]*data-blog-ad-break[^>]*>\s*<\/div>/gi,"").trim()}function vn(s){if(!s)return"";let e=[...s.matchAll(/<div\b[^>]*data-article-segment=/gi)];if(e.length>0){let i=e.map(o=>zt(hn(s,o.index))).filter(Boolean).join(`
`);if(K(i).length>40)return i}let t=/<article[\s\S]*?<\/article>/i.exec(s),r=t?t[0]:"";if(!r)return"";let n=zt(r);return n.length>100?n:""}function Jt(s){if(!s||typeof s!="string")return"";try{let e=new URL(s.trim()),t=e.hostname.toLowerCase();if(t.includes("youtu.be"))return e.pathname.split("/").filter(Boolean)[0]||"";if(t.includes("youtube.com")){let r=e.searchParams.get("v");if(r)return r;let n=e.pathname.split("/").filter(Boolean),i=n.findIndex(o=>o==="embed"||o==="shorts"||o==="live");if(i>=0&&n[i+1])return n[i+1]}}catch{return""}return""}async function bn(s){let e=String(s||"").trim(),t=Jt(e),r={videoId:t,url:e,title:"",author:"take U forward",thumbnailUrl:t?`https://i.ytimg.com/vi/${t}/hqdefault.jpg`:"",fetched:!1};if(!e)return r;let n=t?`https://www.youtube.com/watch?v=${encodeURIComponent(t)}`:e;try{let i=await J(`https://www.youtube.com/oembed?url=${encodeURIComponent(n)}&format=json`,{timeout:4e3});if(i.status>=200&&i.status<300&&i.text){let o=JSON.parse(i.text);return{videoId:t,url:e,title:String(o.title||"").trim(),author:String(o.author_name||"take U forward").trim(),thumbnailUrl:String(o.thumbnail_url||r.thumbnailUrl).trim(),fetched:!0}}}catch{}return r}function yn(s){if(!s||typeof s!="string")return 0;try{let e=new URL(s.trim()),t=e.searchParams.get("t")||e.searchParams.get("start")||"";if(!t)return 0;if(/^\d+$/.test(t))return Number(t);let r=/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/i.exec(t);return r?Number(r[1]||0)*3600+Number(r[2]||0)*60+Number(r[3]||0):0}catch{return 0}}function wn(s){let e=String(s||"").trim();if(!e)return"";let t=/(<h2\b[^>]*>\s*(?:Introduction|Intro|Overview|Summary|Key Takeaway)\s*<\/h2>\s*(?:<p\b[^>]*>[\s\S]*?<\/p>\s*)+)/i;return t.test(e)?e.replace(t,'<div class="tuf-takeaway-card"><div class="tuf-theory-kicker">KEY TAKEAWAY</div>$1</div>'):e}function Vt(s,e=null,t=!1){let r=[];if(s.youtubeUrl){let n=e&&e.videoId||Jt(s.youtubeUrl),i=yn(s.youtubeUrl),o=e||{videoId:n,url:s.youtubeUrl,title:"",author:"take U forward",thumbnailUrl:""},a=o.title||s.title||"Video Tutorial",l=[o.author||"take U forward",s.duration?`~${String(s.duration).replace(/^~/,"")}`:""].filter(Boolean).join(" \xB7 "),c=n?`https://www.youtube-nocookie.com/embed/${encodeURIComponent(n)}?rel=0${i>0?`&start=${i}`:""}`:"",u=c?`<div class="tuf-video-wrap"><iframe src="${I(c)}" title="${I(a)}" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div>`:"";r.push(`<div class="tuf-tutorial-card">${u}<div class="tuf-tutorial-meta"><div class="tuf-theory-kicker">TUTORIAL VIDEO</div><div class="tuf-tutorial-title">${I(a)}</div><div class="muted">${I(l)}</div><div class="tuf-theory-links"><a href="${I(s.youtubeUrl)}">Watch on YouTube \u2197</a></div></div></div>`)}if(!t){let n=[];s.blogUrl&&n.push(`<a href="${I(s.blogUrl)}">Read Editorial / Blog \u2197</a>`),s.tufUrl&&s.tufUrl!==s.blogUrl&&n.push(`<a href="${I(s.tufUrl)}">Open TUF Lesson \u2197</a>`);let i=s.topic?`Conceptual lesson in ${s.topic}${s.duration?` (~${String(s.duration).replace(/^~/,"")})`:""}.`:"Conceptual takeUforward lesson.",o=`<p class="muted">${I(i)} ${I(s.blogUrl?"Could not load the full article body offline; use Read Editorial / Blog above or open in browser.":"Open TUF or Watch Video above to view the complete lesson.")}</p>`,a=n.length?`<div class="tuf-theory-links">${n.join(" \xB7 ")}</div>`:"";r.push(`<div class="tuf-takeaway-card"><div class="tuf-theory-kicker">KEY TAKEAWAY</div>${o}${a}</div>`)}return r.join(`
`)}async function Sn(s){let e=[s.blogUrl,s.tufUrl,s.url].filter((u,d,f)=>u&&f.indexOf(u)===d),t=(async()=>{for(let u of e)if(/takeuforward\.org/i.test(u))try{return await Qt(u)}catch{}return null})(),r=s.youtubeUrl?bn(s.youtubeUrl):Promise.resolve(null),[n,i]=await Promise.all([t,r]);if(!n&&(!i||!i.fetched))return null;let o=Vt(s,i,!!n),a=n?wn(n.statementHtml):"",l=[o,a].filter(Boolean).join(`
`),c=[];return i&&(i.title||s.youtubeUrl)&&c.push(`Tutorial: ${i.title||s.title} (${s.youtubeUrl})`),s.blogUrl&&c.push(`Blog: ${s.blogUrl}`),n&&n.statementText&&c.push(n.statementText),{platform:"takeuforward",slug:n&&n.slug||Q(s.tufUrl||s.blogUrl||"").slug||"",statementHtml:l,statementText:c.join(`

`),samples:[],snippets:{},initialCode:null,theoryVersion:qt}}async function Qt(s){let e=await J(s,{headers:{Accept:"text/html,application/xhtml+xml",Referer:"https://takeuforward.org/"},timeout:1e4});if(e.status<200||e.status>=300||!e.text)throw new Error(`TUF Blog HTTP ${e.status}`);let t=vn(e.text);if(!t)throw new Error("TUF Blog article body not found");return{platform:"takeuforward",slug:"",statementHtml:t,statementText:K(t),samples:[],snippets:{},initialCode:null}}function xn(s){return String(s||"").replace(/&nbsp;/gi," ").replace(/&lt;/gi,"<").replace(/&gt;/gi,">").replace(/&amp;/gi,"&").replace(/&quot;/gi,'"').replace(/&#39;/gi,"'")}async function Cn(s,e){let t=await J(s,{headers:{Accept:"text/html,application/xhtml+xml",Referer:"https://cses.fi/problemset/"},timeout:12e3});if(t.status<200||t.status>=300||!t.text)throw new Error(`CSES HTTP ${t.status}`);let r=t.text,n=/<div class="content">([\s\S]*?)<\/div>\s*(?:<div class="nav|<\/div>)/i.exec(r),i=n?n[1]:r,o=i.replace(/<script[\s\S]*?<\/script>/gi,"").replace(/<style[\s\S]*?<\/style>/gi,"").trim(),a=[],l=i.search(/<h\d[^>]*>\s*Example\s*<\/h\d>/i);if(l>=0){let u=[...i.slice(l).matchAll(/<pre[^>]*>([\s\S]*?)<\/pre>/gi)].map(d=>xn(d[1].replace(/<[^>]+>/g,"")).replace(/\r\n/g,`
`).trim());for(let d=0;d+1<u.length;d+=2)a.push({input:u[d],output:u[d+1]})}return{platform:"cses",slug:String(e||""),statementHtml:o,statementText:K(o),samples:a,snippets:{},initialCode:null}}async function Tn(s,e,t){let r=null;if(s.contestId&&s.problemIndex)try{let l=await J("https://codeforces.com/api/problemset.problems",{timeout:12e3});if(l.status===200){let c=JSON.parse(l.text),u=(c?.result?.problems||[]).find(f=>Number(f.contestId)===Number(s.contestId)&&String(f.index).toUpperCase()===String(s.problemIndex).toUpperCase()),d=(c?.result?.problemStatistics||[]).find(f=>Number(f.contestId)===Number(s.contestId)&&String(f.index).toUpperCase()===String(s.problemIndex).toUpperCase());u&&(r={name:u.name,rating:u.rating||s.rating||null,tags:Array.isArray(u.tags)?u.tags:[],solvedCount:d?d.solvedCount:null})}}catch{}let n="",i=[],o=!1;try{let l=await J(e,{headers:{Accept:"text/html,application/xhtml+xml",Referer:"https://codeforces.com/"},timeout:1e4});if(l.status===200&&l.text.includes("problem-statement")){let c=/<div class="problem-statement">([\s\S]*?)<\/div>\s*<script/i.exec(l.text);n=c?c[1]:""}else(l.status===403||l.status===429||l.status===503)&&(o=!0)}catch{}let a=(r&&r.tags.length?r.tags:s.topicTags)||[];if(!n){let l=[s.contestId?`<li><strong>Contest / Index:</strong> ${I(`${s.contestId}${s.problemIndex||""}`)}</li>`:"",r?.rating||s.rating?`<li><strong>Codeforces Rating:</strong> ${I(String(r?.rating||s.rating))}</li>`:"",r?.solvedCount!==null&&r?.solvedCount!==void 0?`<li><strong>Solved Count:</strong> ${I(Number(r.solvedCount).toLocaleString("en-US"))}</li>`:"",a.length?`<li><strong>Tags:</strong> ${I(a.join(", "))}</li>`:""].filter(Boolean).join(""),c=o?"Codeforces blocked direct HTML download (HTTP 403 Cloudflare check). Use Open Codeforces above to read the statement in your browser or use CF Pilot / Competitive Companion to import testcases.":"Open Codeforces above to view the full problem statement and examples, or run local stdin tests below.";n=`<p><strong>${I(s.title)}</strong></p><ul>${l}</ul><p>${I(c)}</p>`}return{platform:"codeforces",slug:String(t||""),topicTags:a,statementHtml:n,statementText:K(n),samples:i,snippets:{},initialCode:null}}function $n(s){let e=s.leetcodeUrl||s.tufUrl||s.url||"",{platform:t,slug:r}=Q(e),n=[];s.groupName&&n.push(`<li><strong>Step:</strong> ${I(`${s.stepNumber?`${s.stepNumber}. `:""}${s.groupName}`)}</li>`),s.subtopicName&&n.push(`<li><strong>Subtopic:</strong> ${I(`${s.subtopicNumber?`${s.subtopicNumber}. `:""}${s.subtopicName}`)}</li>`),s.duration&&n.push(`<li><strong>Estimated Time:</strong> ${I(s.duration)}</li>`),Array.isArray(s.topicTags)&&s.topicTags.length>0&&n.push(`<li><strong>Topics:</strong> ${I(s.topicTags.join(", "))}</li>`),Array.isArray(s.patternTags)&&s.patternTags.length>0&&n.push(`<li><strong>Patterns:</strong> ${I(s.patternTags.join(", "))}</li>`);let i=s.itemType==="theory"?Vt(s,null,!1):"",o=s.itemType==="theory"?"This item is a takeUforward theory/article lesson.":s.itemType==="contest"?"This item is a takeUforward timed contest module.":"Practice this problem locally in your editor and use the platform links above to view examples or submit online.",a=n.length?`<ul>${n.join("")}</ul>`:"",l=i?`${i}${a}`:`<p><strong>${I(s.title)}</strong></p>${a}<p>${I(o)}</p>`;return{id:s.id,title:s.title,difficulty:s.difficulty||"Medium",url:e,platform:t,slug:r,statementHtml:l,statementText:`${s.title}
${s.blogUrl?`Blog: ${s.blogUrl}
`:""}${s.youtubeUrl?`Tutorial: ${s.youtubeUrl}
`:""}URL: ${e}`,samples:[],snippets:{},initialCode:null,isFallback:!0}}async function kn(s,e,t=!1){let r=e&&typeof e.getLeetCodeMatch=="function"?await e.getLeetCodeMatch(s.id):null,n=r?{...s,...r}:s,i=n.leetcodeUrl||n.gfgUrl||n.csesUrl||n.codeforcesUrl||n.url||"",{platform:o,slug:a}=Q(i),l=null,c;if(e){let p=await e.getProblem(n.id);if(p&&!p.isFallback){let m=Q(n.leetcodeUrl||"").slug,v=o==="gfg"&&!!a&&(p.platform!=="gfg"||p.slug!==a),g=Q(n.gfgUrl||"").slug;if(o==="leetcode"&&p.insteadOfLeetCode===!0&&p.platform==="gfg"&&p.slug===g){if(!t&&!Gt(p))return p;l=p}let P=(!m||p.slug===m)&&!v,H=n.itemType==="theory"&&p.theoryVersion!==qt;if(P&&!t){if(o==="leetcode"&&gn(p))c=4e3;else if(!Gt(p)&&!H)return p}(P||v)&&(l=p)}}let u=null;try{n.itemType==="theory"&&!n.leetcodeUrl&&!n.gfgUrl?u=await Sn(n):o==="leetcode"&&a?u=await Wt(a,c):o==="gfg"&&a?u=await Me(a):o==="cses"&&i?u=await Cn(i,a):o==="codeforces"&&i?u=await Tn(n,i,a):n.blogUrl&&(u=await Qt(n.blogUrl))}catch{u=null}let d=!1;if(u&&u.platform==="leetcode"&&!String(u.statementHtml||"").trim()&&n.gfgUrl)try{let p=Q(n.gfgUrl),m=p.slug?await Me(p.slug):null;m&&(u=m,d=!0)}catch{}if(!u&&!l&&n.gfgUrl&&o!=="gfg")try{let p=Q(n.gfgUrl);p.slug&&(u=await Me(p.slug))}catch{u=null}if(!u&&l)return l;let f=u?{id:n.id,title:u.title||n.title,difficulty:n.difficulty||u.difficulty||"Medium",url:i,platform:u.platform,slug:u.slug,questionId:u.questionId||n.leetcodeQuestionId||"",frontendQuestionId:u.frontendQuestionId||n.leetcodeId||"",topicTags:Array.isArray(u.topicTags)&&u.topicTags.length?u.topicTags:n.topicTags||[],statementHtml:u.statementHtml,statementText:u.statementText,samples:Array.isArray(u.samples)?u.samples:[],snippets:u.snippets||{},initialCode:u.initialCode||null,...u.platform==="gfg"?{inputFormat:u.inputFormat,multipleTestcase:u.multipleTestcase,defaultCase:u.defaultCase,languages:u.languages,detailVersion:u.detailVersion}:{},...u.platform==="leetcode"?{metaData:u.metaData}:{},...u.theoryVersion?{theoryVersion:u.theoryVersion}:{},...d?{insteadOfLeetCode:!0}:{},isFallback:!1}:$n(n);return e&&!f.isFallback&&await e.setProblem(n.id,f),f}Kt.exports={parseUrlInfo:Q,fetchProblemDetails:kn,fetchLeetCodeProblem:Wt,fetchGfgProblem:Me,searchLeetCodeCandidates:ln,searchGfgCandidates:pn,searchCodeforcesCandidates:mn,stripHtmlToText:K}});var ve=z((aa,us)=>{"use strict";var lt="(?:int|signed|int32_t|auto)\\s+main\\s*\\(",Mn=new RegExp(`\\b${lt}`),Nn=/^[ \t]*(?:\/\/|#)[ \t]*(?:\/\/)?[ \t]*Position this line where user code will be pasted\.?[ \t]*\r?\n?/m,Un=/^[ \t]*(?:\/\/|#)[ \t]*\{[ \t]*Driver Code Starts[\s\S]*?^[ \t]*(?:\/\/|#)[ \t]*\}[ \t]*Driver Code Ends[ \t]*\r?\n?/gm,Re=/^[ \t]*(?:\/\/|#)[ \t]*[{}][ \t]*Driver Code (?:Starts|Ends)\.?[ \t]*\r?\n?/gm;function re(s,e){let t=String(s||""),r=t.split(""),n=(a,l)=>{for(let c=a;c<l&&c<r.length;c+=1)r[c]!==`
`&&(r[c]=" ")},i=e==="python",o=0;for(;o<t.length;){let a=t[o],l=t[o+1]||"";if(i&&a==="#"){let c=t.indexOf(`
`,o),u=c<0?t.length:c;n(o,u),o=u;continue}if(!i&&a==="/"&&l==="/"){let c=t.indexOf(`
`,o),u=c<0?t.length:c;n(o,u),o=u;continue}if(!i&&a==="/"&&l==="*"){let c=t.indexOf("*/",o+2),u=c<0?t.length:c+2;n(o,u),o=u;continue}if(i&&(t.startsWith('"""',o)||t.startsWith("'''",o))){let c=t.slice(o,o+3),u=t.indexOf(c,o+3),d=u<0?t.length:u+3;n(o+3,d-3),o=d;continue}if(a==='"'||a==="'"||!i&&a==="`"){let c=o+1;for(;c<t.length&&t[c]!==a&&(a==="`"||t[c]!==`
`);)t[c]==="\\"&&(c+=1),c+=1;n(o+1,c),o=c+1;continue}o+=1}return r.join("")}function ss(s,e){return re(s,e).trim()!==""}function rs(s,e){let t=String(s||""),r=re(t,e);switch(e){case"cpp":case"c":return Mn.test(r);case"java":return/\bstatic\s+void\s+main\s*\(/.test(r);case"csharp":return/\bstatic\s+(?:async\s+)?(?:void|int|Task)\s+Main\s*\(/.test(r);case"python":{let n=/^if\s+__name__\s*==\s*['"]/m.exec(r);return!!n&&/^if\s+__name__\s*==\s*['"]__main__['"]/.test(t.slice(n.index))}case"javascript":return/process\.stdin/.test(r)||/\brequire\s*\(/.test(r)&&/require\(\s*['"](?:node:)?(?:readline|fs)['"]\s*\)/.test(t);default:return!1}}function ns(s,e){let t=s?.initialCode?.[e];return t&&ss(t,e)?t:void 0}function is(s,e,t){let r=a=>String(a||"").replace(Re,"").replace(/\s+/g,""),{before:n,after:i}=ut(e,t),o=r(i);return o.length<40&&(o=r(n),o.length<120)?!1:r(s).includes(o.slice(-120))}function Fe(s){let e=re(s),t=[],r=/(?:class|interface|enum|record)\s+([A-Za-z_]\w*)/y,n=0,i=null,o=null;for(let a=0;a<e.length;a+=1){let l=e[a];if(n===0&&!i&&/[cier]/.test(l)&&(a===0||!/[\w$]/.test(e[a-1]))){r.lastIndex=a;let c=r.exec(e);if(c){i={name:c[1],start:e.lastIndexOf(`
`,a)+1},a+=c[0].length-1;continue}}l===";"&&n===0?i=null:l==="{"?(n===0&&i&&(o=i,i=null),n+=1):l==="}"&&(n=Math.max(0,n-1),n===0&&o&&(t.push({name:o.name,start:o.start,end:a+1}),o=null))}return t}function os(s){let e=String(s||"").replace(/\r\n/g,`
`),t=Fe(e)[0];if(!t)return e;let r=e.slice(0,t.start),n=[],i=e.slice(t.start).replace(/^[ \t]*import\s+(?:static\s+)?[\w.]+(?:\.\*)?\s*;[ \t]*\n?/gm,l=>(n.push(l.trim()),""));if(n.length===0)return e;let o=new Set(r.split(`
`).map(l=>l.trim())),a=n.filter((l,c)=>!o.has(l)&&n.indexOf(l)===c);return`${a.join(`
`)}${a.length?`
`:""}${r}${i}`}function Ln(s){return/\bsync_with_stdio\b/.test(s)||/\b(scanf|printf|gets)\b/.test(s)?s:s.replace(new RegExp(`(${lt}[^)]*\\)\\s*(?:->\\s*int\\s*)?\\{\\s*\\r?\\n)`),`$1    ios::sync_with_stdio(false);
    cin.tie(nullptr);

`)}function ut(s,e){let t=String(s||"").replace(/\r\n/g,`
`),r=Nn.exec(t);if(r)return{before:t.slice(0,r.index),after:t.slice(r.index+r[0].length)};if(e==="cpp"||e==="c"){let n=new RegExp(`^[ \\t]*${lt}`,"m").exec(t);if(n)return{before:t.slice(0,n.index),after:t.slice(n.index)}}if(e==="python"){let n=/^if\s+__name__\s*==\s*['"]__main__['"]\s*:/m.exec(t);if(n)return{before:t.slice(0,n.index),after:t.slice(n.index)};let i=t.split(`
`),o=c=>/^(?:import\s|from\s|def\s|class\s|async\s+def\s|@)/.test(c),a=c=>/^\S/.test(c)&&!/^#/.test(c)&&!/^[)\]}]/.test(c),l=-1;i.forEach((c,u)=>{/^(?:def\s|class\s|async\s+def\s|@)/.test(c)&&(l=u)});for(let c=l+1;c<i.length;c+=1)if(a(i[c])&&!o(i[c]))return{before:c>0?`${i.slice(0,c).join(`
`)}
`:"",after:i.slice(c).join(`
`)}}return{before:t,after:""}}function _n(s,e,t,r){let n=r?.markers!==!1,i=t==="python"?"#":"//",{before:o,after:a}=ut(s,t);o=o.replace(Re,""),a=a.replace(Re,""),t==="java"&&(o=o.replace(/^([ \t]*)public\s+((?:final\s+)?class\s+)/gm,"$1$2"),a=a.replace(/^([ \t]*)public\s+((?:final\s+)?class\s+)/gm,"$1$2")),t==="cpp"&&!/#include/.test(o)&&(o=`#include <bits/stdc++.h>
using namespace std;

${o}`),t==="cpp"&&r?.fastIo&&!/\b(scanf|printf|gets)\b/.test(o)&&(a=Ln(a));let l=(d,f)=>{let p=d.replace(/^\s*\n/,"").trimEnd();return p?n?`${i}{ ${f}
${p}
${i} } Driver Code Ends
`:`${p}
`:""},u=[l(o,"Driver Code Starts"),`${String(e||"").replace(/\r\n/g,`
`).trim()}
`,l(a,"Driver Code Starts.")].filter(Boolean).join(`
`);return t==="java"&&!n?os(u):u}var es="(?:t|tc|tt|tests?|test_?cases?)";function Rn(s,e){let t=String(s||"");return/^[ \t]*(?:\/\/|#)[ \t]*\{[ \t]*Driver Code Starts/m.test(t)?!0:rs(t,e)}function as(s,e){let t=String(s||"");if(e==="python"){let a=/^if\s+__name__\s*==\s*['"]__main__['"]\s*:/m.exec(t),l=a?t.slice(a.index):t,c=a?/^\s+(\w+)\(\)\s*$/m.exec(l):null,u=c?new RegExp(`^def\\s+${c[1]}\\s*\\([^)]*\\)\\s*:[^\\n]*\\n((?:[ \\t]+[^\\n]*\\n|[ \\t]*\\n)*)`,"m").exec(t):null;return u&&(l=`${u[1]}
${l}`),new RegExp(`\\b${es}\\s*=\\s*int\\s*\\(\\s*(?:input|sys\\.stdin\\.readline)\\s*\\(\\s*\\)`,"i").test(l)||/for\s+\w+\s+in\s+range\s*\(\s*int\s*\(\s*(?:input|sys\.stdin\.readline)\s*\(\s*\)/.test(l)}let r=re(t,e),n=0;e==="cpp"||e==="c"?n=Math.max(0,r.search(/\b(?:int|signed|int32_t|auto)\s+main\s*\(/)):e==="java"&&(n=Math.max(0,r.search(/\bstatic\s+void\s+main\s*\(/)));let i=r.slice(n),o=es;return new RegExp(`\\bwhile\\s*\\(\\s*${o}\\s*--`,"i").test(i)||new RegExp(`\\bwhile\\s*\\(\\s*--\\s*${o}\\b`,"i").test(i)||new RegExp(`\\bcin\\s*>>\\s*${o}\\b`,"i").test(i)||new RegExp(`\\bscanf\\s*\\(\\s*"[^"]*"\\s*,\\s*&\\s*${o}\\s*\\)`,"i").test(i)||new RegExp(`\\b${o}\\s*=\\s*(?:Integer\\.parseInt|Number|parseInt|\\w+\\.nextInt)\\s*\\(`,"i").test(i)||new RegExp(`;\\s*\\w+\\s*<\\s*${o}\\s*;`,"i").test(i)||/\bstoi\s*\(\s*ts\s*\)/.test(i)}function cs(s,e,t){let r=ns(t,e);return/^[ \t]*(?:\/\/|#)[ \t]*\{[ \t]*Driver Code Starts/m.test(s)||!!(r&&is(s,r,e))}function Fn(s,e,t,r){return(!!r||cs(s,e,t))&&typeof t?.multipleTestcase=="boolean"?t.multipleTestcase:r?!0:as(s,e)}function Dn(s){let t=re(s).search(/\bstatic\s+void\s+main\s*\(/),r=Fe(s);return(t>=0?r.find(i=>t>=i.start&&t<i.end):void 0)?.name??r[0]?.name??"Main"}function jn(s){let e=re(s);return Fe(s).find(r=>/^\s*public\b/.test(e.slice(r.start,r.end).split("{")[0]))?.name}function De(s){return String(s??"").replace(/\r\n/g,`
`).split(`
`).map(e=>e.trimEnd()).join(`
`).trim()}function ls(s){return De(String(s??"").replace(/\r\n/g,`
`).split(`
`).filter(e=>e.trim()!=="~").join(`
`))}function _e(s){return De(s).replace(/[\[\](),"'{}]/g," ").split(/\s+/).filter(Boolean).map(e=>{let t=e.toLowerCase();return t==="true"?"1":t==="false"?"0":e})}function On(s){let e=De(s);if(!/^\[\s*\[[\s\S]*\]\s*\]$/.test(e))return null;let t=[],r=0,n=-1;for(let i=0;i<e.length;i++)e[i]==="["?(r+=1,r===2&&(n=i+1)):e[i]==="]"&&(r===2&&n>=0&&t.push(e.slice(n,i)),r-=1);return t}function ts(s,e){if(s.length!==e.length)return!1;for(let t=0;t<s.length;t++){if(s[t]===e[t])continue;let r=/^[+-]?(\d+\.\d*|\.\d+|\d+)(e[+-]?\d+)?$/i;if(r.test(s[t])&&r.test(e[t])&&(s[t].includes(".")||e[t].includes("."))){let n=Number(s[t]),i=Number(e[t]);if(Math.abs(n-i)<=1e-6*Math.max(1,Math.abs(i)))continue}return!1}return!0}function Hn(s,e){let t=ls(s),r=De(e);if(t===r)return!0;let n=On(r),i=t.split(`
`).filter(o=>o.trim()!=="");return n&&n.length>1&&i.length>1&&!/[\[\]]/.test(t)?n.length===i.length&&n.every((o,a)=>ts(_e(i[a]),_e(o))):ts(_e(t),_e(r))}us.exports={DRIVER_REGION_RE:Un,DRIVER_MARKER_LINE_RE:Re,blankCommentsAndStrings:re,hasCode:ss,hasEntryPoint:rs,usableHarness:ns,containsHarnessTail:is,topLevelClasses:Fe,hoistJavaImports:os,splitHarness:ut,composeWithHarness:_n,hasDriver:Rn,hasSiteDriver:cs,readsTestCount:as,needsTestCount:Fn,javaMainClass:Dn,javaPublicClass:jn,cleanProgramOutput:ls,outputsMatch:Hn}});var ws=z((ca,ys)=>{"use strict";var dt=require("node:fs/promises"),ft=require("node:path"),{DRIVER_REGION_RE:Bn,DRIVER_MARKER_LINE_RE:Gn,composeWithHarness:ds,hasCode:zn,hasEntryPoint:ps,usableHarness:Wn}=ve(),ms={cpp:"cpp",java:"java",python:"py",javascript:"js",c:"c"},qn={".cpp":"cpp",".cc":"cpp",".cxx":"cpp",".java":"java",".py":"python",".js":"javascript",".c":"c"};function pt(s){let e=String(s||"").trim().toLowerCase();return e==="school"||e==="basic"||e==="easy"?"Easy":e==="hard"?"Hard":"Medium"}function ne(s){return String(s||"General").replace(/[<>:"/\\|?*]+/g," ").replace(/\s+/g," ").trim()||"General"}var Jn={a2z:"A2Z",sde:"SDE Sheet","planly-mark":"Planly","pattern-mastery":"Pattern Mastery","a2z-suggested":"Suggested Practice"},Vn=new Set(["a2z","planly-mark","pattern-mastery","a2z-suggested"]),Qn=new Set(["planly-mark","pattern-mastery"]);function gs(s,e,t,r="cpp"){let n=ms[r]||"cpp",i=Jn[t.sheetType]||"A2Z",o=t.stepNumber?`${t.stepNumber}. `:"",a=ne(`${o}${t.groupName}`),l=t.subtopicName?ne(`${t.subtopicNumber?`${t.subtopicNumber}. `:""}${t.subtopicName}`):null,c=pt(t.difficulty),u=ne(t.id),d=ne(e||"Striver"),f=[s,d,i];if(Qn.has(t.sheetType)){let p=t.orderIndex?`${String(t.orderIndex).padStart(3,"0")}. `:"";f.push(ne(`${p}${t.id}`),`${u}.${n}`)}else if(f.push(a),l&&f.push(l),Vn.has(t.sheetType)){let p=t.orderIndex?`${String(t.orderIndex).padStart(2,"0")}. `:"";f.push(ne(`${p}${t.id}`),`${u}.${n}`)}else f.push(c,u,`${u}.${n}`);return ft.join(...f)}function hs(s){let e=[`Problem: ${s.title}`,`Source: ${s.tufUrl||s.url||"takeUforward Striver DSA"}`];return s.leetcodeUrl&&e.push(`LeetCode: ${s.leetcodeUrl}`),e.push(`Difficulty: ${pt(s.difficulty)}`),`/*
${e.join(`
`)}
*/`}function fs(s,e){let t=String(s||"").trim(),r=hs(e),n=`int main()
{
    ios_base::sync_with_stdio(false);
    cin.tie(nullptr);
    cout.tie(nullptr);
    int t;
    cin >> t;
    while (t--)
    {
        // code here

    }
    return 0;
}`;if(!t)return`#include <bits/stdc++.h>
using namespace std;
${r}
class Solution {
  public:
    void solve() {
        // Write your solution here
    }
};

${n}
`;if(/\bint\s+main\s*\(/.test(t)){let i=/#include\s*<bits\/stdc\+\+\.h>/.test(t),o=/using\s+namespace\s+std\s*;/.test(t);return`${[i?"":"#include <bits/stdc++.h>",o?"":"using namespace std;",r].filter(Boolean).join(`
`)}
${t}
`}return`#include <bits/stdc++.h>
using namespace std;
${r}
${t}

${n}
`}function vs(s,e){return!!(s&&s.platform==="gfg")&&ps((s.snippets||{})[e],e)}function Kn(s,e){if(!s||s.platform!=="gfg")return null;let t=String((s.snippets||{})[e]||"").replace(/\r\n/g,`
`);if(vs(s,e))return`${t.trimEnd()}
`;let r=Wn(s,e);if(!t.trim()||!r)return null;if(e!=="cpp")return ds(r,t,e);if(!ps(r,"cpp"))return null;let n=t.replace(/^\s*#include[^\n]*\n/gm,"").replace(/^\s*using\s+namespace\s+std;\s*\n?/gm,"");return ds(r,n,"cpp",{fastIo:!0})}function bs(s,e,t="cpp"){let n=(e&&e.snippets||{})[t]||"",i=Kn(e,t);if(i){let o=t==="python"?"#":"//";return`${t==="cpp"?hs(s):`${o} Problem: ${s.title}
${o} Source: ${s.url}`}

${i}`}return t==="cpp"?fs(n,s):t==="python"?n?`# Problem: ${s.title}
# Source: ${s.url}

${n}

if __name__ == "__main__":
    pass
`:`# Problem: ${s.title}
# Source: ${s.url}

class Solution:
    def solve(self):
        pass

if __name__ == "__main__":
    Solution().solve()
`:t==="java"?n?`// Problem: ${s.title}
// Source: ${s.url}
import java.util.*;

${n}
`:`// Problem: ${s.title}
// Source: ${s.url}
import java.util.*;

class Solution {
    public static void main(String[] args) {
        // Write your solution here
    }
}
`:t==="javascript"?n?`// Problem: ${s.title}
// Source: ${s.url}

${n}
`:`// Problem: ${s.title}
// Source: ${s.url}

function solve() {
    // Write your solution here
}

solve();
`:t==="c"?n?`// Problem: ${s.title}
// Source: ${s.url}
#include <stdio.h>

${n}
`:`// Problem: ${s.title}
// Source: ${s.url}
#include <stdio.h>

int main(void) {
    return 0;
}
`:fs(n,s)}async function Yn(s,e,t,r,n="cpp"){let i=gs(s,e,t,n);try{return await dt.access(i),{filePath:i,created:!1}}catch{await dt.mkdir(ft.dirname(i),{recursive:!0});let o=bs(t,r,n);return await dt.writeFile(i,o,"utf8"),{filePath:i,created:!0}}}function Zn(s){let e=/\bclass\s+Solution\b/.exec(s);if(!e)return null;let t=s.indexOf("{",e.index);if(t<0)return null;let r=0,n=!1,i="",o=!1,a=!1;for(let l=t;l<s.length;l+=1){let c=s[l],u=s[l+1]||"";if(o){c===`
`&&(o=!1);continue}if(a){c==="*"&&u==="/"&&(a=!1,l+=1);continue}if(n){if(c==="\\"){l+=1;continue}c===i&&(n=!1);continue}if(c==="/"&&u==="/"){o=!0,l+=1;continue}if(c==="/"&&u==="*"){a=!0,l+=1;continue}if(c==='"'||c==="'"){n=!0,i=c;continue}if(c==="{"&&(r+=1),c==="}"&&(r-=1,r===0)){let d=l+1;return s[d]===";"&&(d+=1),s.slice(e.index,d).trim()}}return null}function Xn(s,e="cpp"){let t=String(s||""),r=t.replace(/\r\n/g,`
`),n=r.replace(Bn,"");if(n!==r){let c=n.replace(Gn,"").trim();if(zn(c,e))return c}if(e==="cpp"||e==="java"){let c=Zn(t);if(c)return c}let i=t.split(/\r?\n/),o=[],a=!1,l=0;for(let c of i){let u=c.trim();if(a){for(let d of c)d==="{"&&(l+=1),d==="}"&&(l-=1);l<=0&&(a=!1)}else{if(u.startsWith("// Problem:")||u.startsWith("// Source:")||u.startsWith("// Difficulty:")||/^#include\b/.test(u)||/^using\s+namespace\s+std\s*;/.test(u))continue;if(/^int\s+main\s*\(/.test(u)){a=!0;for(let d of c)d==="{"&&(l+=1),d==="}"&&(l-=1);l<=0&&u.includes("}")&&(a=!1);continue}if(/^if\s+__name__\s*==\s*['"]__main__['"]\s*:/.test(u))break;o.push(c)}}return o.join(`
`).trim()||t.trim()}function ei(s){let e=ft.extname(s||"").toLowerCase();return qn[e]||"cpp"}ys.exports={LANGUAGE_EXT:ms,normalizeDifficulty:pt,sanitizeSegment:ne,buildSolutionPath:gs,generateTemplate:bs,ensureSolutionFile:Yn,extractSubmissionCode:Xn,isWholeProgram:vs,detectLanguageFromPath:ei}});var bt=z((da,Fs)=>{"use strict";var{spawn:_s}=require("node:child_process"),Z=require("node:fs/promises"),ii=require("node:os"),G=require("node:path"),{cleanProgramOutput:oi,hasSiteDriver:ai,hoistJavaImports:ci,javaMainClass:As,javaPublicClass:Ms,needsTestCount:Ns,outputsMatch:li}=ve(),Us=1e7,ui=["C:\\msys64\\mingw64\\bin\\g++.exe","C:\\msys64\\ucrt64\\bin\\g++.exe","C:\\MinGW\\bin\\g++.exe"],di=["C:\\msys64\\mingw64\\bin\\gcc.exe","C:\\msys64\\ucrt64\\bin\\gcc.exe","C:\\MinGW\\bin\\gcc.exe"];async function Ls(s){try{return await Z.access(s),!0}catch{return!1}}function fi(s){try{process.platform==="win32"?_s("taskkill",["/pid",String(s.pid),"/T","/F"],{windowsHide:!0,stdio:"ignore"}).on("error",()=>{try{s.kill()}catch{}}):process.kill(-s.pid,"SIGKILL")}catch{try{s.kill("SIGKILL")}catch{}}}function He(s,e,t,r="",n=1e4,i=void 0,o=null){return new Promise(a=>{let l=Date.now(),c="",u="",d=!1,f=!1,p,m,v=M=>{f||(f=!0,clearTimeout(p),clearTimeout(m),a({exitCode:M,stdout:c,stderr:u,timedOut:d,durationMs:Date.now()-l}))},g;try{g=_s(s,e,{cwd:t,env:i,detached:process.platform!=="win32",windowsHide:!0})}catch(M){u=M.message,v(-1);return}let C=()=>{d=!0,fi(g),m=setTimeout(()=>v(-1),1500)};p=setTimeout(C,n);let P=o?o.limit:0,H=0,pe=()=>{if(f||d||P<=0)return;if(c.indexOf(o.marker,H)<0){H=Math.max(H,c.length-o.marker.length);return}H=c.lastIndexOf(o.marker)+o.marker.length,P-=1,clearTimeout(p),p=setTimeout(C,n)};g.stdout.setEncoding("utf8"),g.stderr.setEncoding("utf8"),g.stdout.on("data",M=>{c.length<Us&&(c+=M),o&&pe()}),g.stderr.on("data",M=>{u.length<Us&&(u+=M)}),g.on("error",M=>{u=u||M.message,v(-1)}),g.on("close",M=>v(typeof M=="number"?M:-1)),g.stdin.on("error",()=>{}),r&&g.stdin.write(r),g.stdin.end()})}function pi(s){if(process.platform!=="win32"||!G.isAbsolute(s))return;let e={...process.env},t=Object.keys(e).find(n=>n.toUpperCase()==="PATH")||"PATH",r=G.dirname(s);return e[t]=e[t]?`${r}${G.delimiter}${e[t]}`:r,e}async function ye(s,e={}){if(e&&e[s])return e[s];if(process.platform==="win32"){if(s==="cpp"){for(let t of ui)if(await Ls(t))return t;return"g++"}if(s==="c"){for(let t of di)if(await Ls(t))return t;return"gcc"}if(s==="python")return"python"}return s==="cpp"?"g++":s==="c"?"gcc":s==="python"?"python3":s==="javascript"?"node":s==="java"?"javac":"g++"}function vt(s){return String(s||"").replace(/\r\n/g,`
`).split(`
`).map(e=>e.trimEnd()).join(`
`).trim()}async function Rs(s,e,t={},r=null,n=null){let i=await Z.mkdtemp(G.join(ii.tmpdir(),"tuf-striver-")),o=G.dirname(s);if(e==="cpp"||e==="c"){let a=await ye(e,t),l=G.join(i,process.platform==="win32"?"solution.exe":"solution"),c=pi(a),u=e==="cpp"?"-std=gnu++17":"-std=gnu11",d=[s];if(n!==null){let p=G.join(i,"generated.cpp");await Z.writeFile(p,n,"utf8"),d=["-iquote",o,p]}let f=await He(a,[u,"-O2",...d,"-o",l,...e==="c"?["-lm"]:[]],o,"",2e4,c);return f.exitCode!==0?{tempDir:i,ok:!1,error:f.stderr||f.stdout||"Compilation failed"}:{tempDir:i,ok:!0,runCmd:l,runArgs:[],runCwd:o,runEnv:c}}if(e==="java"){let a=await ye("java",t),l=a==="javac"?"java":G.join(G.dirname(a),"java"),c=s,u=G.basename(s,".java");if(r!==null){let f=ci(r);c=G.join(i,`${Ms(f)||u}.java`),u=As(f),await Z.writeFile(c,f,"utf8")}else{let f=await Z.readFile(s,"utf8"),p=Ms(f);u=As(f),p&&p!==G.basename(s,".java")&&(c=G.join(i,`${p}.java`),await Z.writeFile(c,f,"utf8"))}let d=await He(a,["-encoding","UTF-8","-d",i,c],o,"",2e4);return d.exitCode!==0?{tempDir:i,ok:!1,error:(d.stderr||d.stdout||"Java compilation failed").split(c).join(s)}:{tempDir:i,ok:!0,runCmd:l,runArgs:["-cp",i,u],runCwd:o}}if(e==="python"){let a=await ye("python",t);return{tempDir:i,ok:!0,runCmd:a,runArgs:[s],runCwd:o}}if(e==="javascript"){let a=await ye("javascript",t);return{tempDir:i,ok:!0,runCmd:a,runArgs:[s],runCwd:o}}return{tempDir:i,ok:!1,error:`Unsupported language: ${e}`}}async function mi(s,e,t=[],r={},n=null){let i=null,o=!1;if(n&&n.platform==="gfg"){let d=await Z.readFile(s,"utf8");ai(d,e,n)?i=d:o=Ns(d,e,n)}let a=i!==null&&Ns(i,e,n)?`1
`:"",l=await Rs(s,e,r,i),c=()=>Z.rm(l.tempDir,{recursive:!0,force:!0}).catch(()=>{}),u=Array.isArray(t)&&t.length>0?t:[{input:"",output:""}];if(!l.ok)return await c(),{compiled:!1,compileError:l.error,results:[]};try{let d=[];for(let f=0;f<u.length;f+=1){let p=u[f]||{},m=String(p.output||"");if(p.skipReason){d.push({index:f+1,input:"",expected:m,actual:"",stderr:p.skipReason,exitCode:0,timedOut:!1,durationMs:0,passed:!1,skipped:!0});continue}let v=String(p.input||""),g=p.judgeCase?v.replace(/\r\n/g,`
`):v.replace(/\r\n/g,`
`).replace(/\s+$/,""),C=i!==null||!!(p.judgeCase&&n&&n.platform==="gfg");i!==null?v=`${a}${g}
`:C&&(v=`${o?`1
`:""}${g}
`);let P=await He(l.runCmd,l.runArgs,l.runCwd,v,1e4,l.runEnv),H=vt(m),pe=C?li(P.stdout,m):vt(P.stdout)===H,M=!P.timedOut&&P.exitCode===0&&(H===""||pe);d.push({index:f+1,input:v,expected:m,actual:C?oi(P.stdout):P.stdout,stderr:P.stderr,exitCode:P.exitCode,timedOut:P.timedOut,durationMs:P.durationMs,passed:M})}return{compiled:!0,compileError:"",results:d}}finally{await c()}}Fs.exports={compileAndPrepare:Rs,resolveCompiler:ye,runCommandWithInput:He,runSamples:mi,normalizeOutput:vt}});var wt=z((fa,Bs)=>{"use strict";function gi(s){let e=String(s??""),t=0,r=()=>{for(;/\s/.test(e[t]||"");)t+=1},n=()=>{let c=e.slice(t).trim();throw new Error(c?`could not read "${Ds(c)}"`:"the value ends too early")},i=c=>{c.lastIndex=t;let u=c.exec(e);return u&&(t+=u[0].length),u&&u[0]},o=()=>{let c=[];if(t+=1,r(),e[t]==="]")return t+=1,{kind:"array",items:c};for(;;){c.push(a()),r();let u=e[t];if(u!==","&&u!=="]"&&n(),t+=1,u==="]")return{kind:"array",items:c}}},a=()=>{if(r(),e[t]==="[")return o();if(e[t]==='"'){let d=t,f=i(/"(?:[^"\\]|\\.)*"/y);try{return{kind:"string",value:JSON.parse(f)}}catch{t=d,n()}}let c=i(/-?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?(?![\w.])/y);if(c)return{kind:"number",text:c};let u=i(/(?:true|false|null)\b/y);return u?u==="null"?{kind:"null"}:{kind:"bool",value:u==="true"}:n()};if(!e.trim())throw new Error("it is empty");let l=a();return r(),t<e.length&&n(),l}function Ds(s){return s.length>40?`${s.slice(0,40)}...`:s}var yt={int:"int",int32_t:"int",long:"long long","long int":"long long","long long":"long long","long long int":"long long",int64_t:"long long",double:"double",bool:"bool",char:"char",string:"string"};function js(s){let e=String(s||"").replace(/\b(?:const|struct)\b|&|\bstd\s*::/g," ").replace(/\s+/g," ").trim();if(Object.prototype.hasOwnProperty.call(yt,e))return{kind:yt[e],cpp:yt[e]};let t=/^(ListNode|TreeNode) ?\*$/.exec(e);if(t)return{kind:t[1],cpp:`${t[1]}*`};let r=/^vector ?<(.*)>$/.exec(e),n=r&&js(r[1]);return n?{kind:"vector",cpp:`vector<${n.cpp}>`,item:n}:null}function Os(s){return s.kind==="vector"?Os(s.item):s.kind==="ListNode"||s.kind==="TreeNode"}var hi={int:[-(2n**31n),2n**31n-1n],"long long":[-(2n**63n),2n**63n-1n]},vi={int:"a whole number such as 9","long long":"a whole number such as 9",double:"a number such as 2.5",bool:"true or false",char:'one character in double quotes such as "a"',string:'text in double quotes such as "abc"',vector:"a list such as [1,2,3]",ListNode:"a list of whole numbers such as [1,2,3]",TreeNode:"a level-order list such as [1,null,2]"};function Hs(s){switch(s.kind){case"number":return s.text;case"string":return Ds(JSON.stringify(s.value));case"bool":return String(s.value);case"null":return"null";default:return"a list"}}function bi(s){let e="";for(let t of Buffer.from(s,"utf8")){let r=String.fromCharCode(t);e+=/[\w !#$%&'()*+,\-./:;<=>@[\]^{|}~]/.test(r)?r:`\\${t.toString(8).padStart(3,"0")}`}return`"${e}"`}function yi(s,e){let t=BigInt(s),[r,n]=hi[e];if(t<r||t>n)throw new Error(`${s} does not fit into ${e}`);let i=e==="int"?"":"LL";return t===r?`(${t+1n}${i} - 1)`:`${t}${i}`}function Be(s,e){let t=()=>new Error(`expected ${vi[e.kind]}, got ${Hs(s)}`);switch(e.kind){case"int":case"long long":if(s.kind!=="number"||!/^-?\d+$/.test(s.text))throw t();return yi(s.text,e.kind);case"double":if(s.kind!=="number")throw t();if(!Number.isFinite(Number(s.text)))throw new Error(`${s.text} does not fit into double`);return/[.eE]/.test(s.text)?s.text:`${s.text}.0`;case"bool":if(s.kind!=="bool")throw t();return String(s.value);case"char":if(s.kind!=="string"||Buffer.byteLength(s.value)!==1)throw t();return`char(${s.value.charCodeAt(0)})`;case"string":if(s.kind!=="string")throw t();return`string(${bi(s.value)}, ${Buffer.byteLength(s.value)})`;case"vector":if(s.kind!=="array")throw t();return`${e.cpp}{${s.items.map(r=>Be(r,e.item)).join(", ")}}`;case"ListNode":if(s.kind!=="array")throw t();return`lc_harness::lcList<ListNode>({${s.items.map(r=>Be(r,{kind:"int"})).join(", ")}})`;case"TreeNode":if(s.kind!=="array")throw t();return`lc_harness::lcTree<TreeNode>({${wi(s.items).join(", ")}})`;default:throw t()}}function wi(s){let e=1;return s.map(t=>{if(t.kind==="null")return e-=1,"std::nullopt";if(e<=0)throw new Error(`${Hs(t)} has no parent node in this level-order list`);return e+=1,`std::optional<int>(${Be(t,{kind:"int"})})`})}Bs.exports={parseValue:gi,parseType:js,holdsNodes:Os,cppExpression:Be}});var St=z((pa,Qs)=>{"use strict";var Si=require("node:crypto"),{blankCommentsAndStrings:xi,hasEntryPoint:Ci}=ve(),{parseValue:Ti,parseType:ie,holdsNodes:$i,cppExpression:ki}=wt(),Pi="{ios_base::sync_with_stdio(false);cin.tie(nullptr);cout.tie(nullptr);intt;cin>>t;while(t--){}return0;}",Ii=/\b(?:(?:int|signed|int32_t|auto|void)\s+)main\s*\([^)]*\)\s*(?:->\s*int\s*)?(?=\{)/g;function ze(s){let e=s.replace(/\b\d[\da-fA-FxXbB]*(?:'[\da-fA-F]+)+/g,t=>t.replace(/'/g,"0"));return xi(e,"cpp")}function we(s,e){let[t,r]=s[e]==="("?["(",")"]:["{","}"],n=0;for(let i=e;i<s.length;i+=1)if(s[i]===t)n+=1;else if(s[i]===r&&(n-=1,n===0))return i+1;return s.length}function zs(s){return[...s.matchAll(Ii)].map(e=>{let t=e.index+e[0].length;return{start:e.index,body:t,end:we(s,t)}})}function Ws(s){let e=s;for(let{start:t,end:r}of zs(ze(s)).reverse())e=e.slice(0,t)+e.slice(t,r).replace(/[^\n]/g,"")+e.slice(r);return e}function Ei(s){let e=ze(String(s||"")),t=zs(e);return t.length?t.some(({body:r,end:n})=>e.slice(r,n).replace(/\s+/g,"")!==Pi):Ci(s,"cpp")}function Ai(s){let e=[],t=0,r="";for(let n of s)"<([{".includes(n)?t+=1:">)]}".includes(n)&&(t-=1),n===","&&t===0?(e.push(r),r=""):r+=n;return[...e,r].map(n=>n.trim()).filter(Boolean)}function Mi(s){return/^\s*(?:void)?\s*$/.test(s)?[]:Ai(s).map((e,t)=>{let r=e.split("=")[0].trim(),n=/^([\s\S]*[\s&*>])([A-Za-z_]\w*)$/.exec(r),i=n&&!/^(?:int|long|double|bool|char|string)$/.test(n[2]),o=(i?n[1]:r).replace(/\s+/g," ").trim();return{name:i?n[2]:`arg${t+1}`,type:o}})}function Ni(s){let e=s.replace(/^[ \t]*#.*$/gm,"").replace(/\[\[[^\]]*\]\]/g," ").trim(),t=0,r=-1;for(let l=0;l<e.length&&r<0;l+=1)if(e[l]==="<")t+=1;else if(e[l]===">")t-=1;else{if(e[l]==="="&&t===0)return null;e[l]==="("&&t===0&&(r=l)}if(r<0)return null;let n=/^([\s\S]*?)(~?[A-Za-z_]\w*)\s*$/.exec(e.slice(0,r));if(!n)return null;let i=we(e,r),o=/->\s*([\s\S]+)$/.exec(e.slice(i)),a=(o?o[1]:n[1]).replace(/\b(?:static|inline|virtual|constexpr|explicit)\b/g," ").replace(/\s+/g," ").trim();return{name:n[2],returns:a,params:Mi(e.slice(r+1,i-1))}}function Ui(s,e,t){let r=[],n=we(s,e)-1,i=t,o=e+1,a=o,l=()=>{let c=i&&Ni(s.slice(o,a));c&&r.push(c)};for(;a<n;){let c=/(public|private|protected)\s*:(?!:)/y;c.lastIndex=a;let u=s.slice(o,a).trim()===""?c.exec(s):null;u?(i=u[1]==="public",a+=u[0].length,o=a):s[a]==="("?a=we(s,a):s[a]==="{"?(l(),a=we(s,a),o=a):s[a]===";"?(l(),a+=1,o=a):a+=1}return r}var Se=s=>({unsupported:s}),Ge="it asks for a class with several methods (a design problem), not for one method";function qs(s,e){let t=ze(String(s||"")),r=/\b(class|struct)\s+(\w+)\s*(?:final\s*)?(?::[^{;]*)?\{/g,n=[...t.matchAll(r)],i=n.find(c=>c[2]==="Solution");if(!i){let c=n.find(u=>!/^(?:ListNode|TreeNode|Node)$/.test(u[2]));return Se(c?`there is no class Solution (found ${c[2]}): ${Ge}`:"there is no class Solution")}let o=Ui(t,i.index+i[0].length-1,i[1]==="struct");if(o.some(c=>c.name==="Solution"&&c.params.length))return Se(`the constructor of Solution takes arguments: ${Ge}`);let a=o.filter(c=>/^\w/.test(c.returns)&&!/^~|^operator/.test(c.name)),l=e?a.find(c=>c.name===e):a[0];return l?{method:l}:Se(`class Solution has no public method${e?` named ${e}`:""}`)}function Js(s,e){if(!s.params.length&&s.returns==="void")return`${s.name} takes and returns nothing`;for(let{name:n,type:i}of s.params)if(!ie(i))return`parameter ${n} has the type ${i}`;if(s.returns!=="void"&&!ie(s.returns))return`${s.name} returns ${s.returns}`;let t=e&&e.params||[];if(!t.length)return null;if(t.length!==s.params.length)return`LeetCode prepares the arguments itself (its input is ${t.map(i=>i.name).join(", ")}; the method takes ${s.params.length})`;let r=s.params.find((n,i)=>$i(ie(n.type))&&!/ListNode|TreeNode/.test(t[i].type));return r?`LeetCode prepares ${r.name} itself: the input only has the value of that node`:null}var Li=`// Like LeetCode, stop at an index outside a vector or string instead of reading on.
#ifndef _GLIBCXX_ASSERTIONS
#define _GLIBCXX_ASSERTIONS
#endif
#include <bits/stdc++.h>

namespace lc_harness {

const size_t kMaxNodes = 1000000;

template <class Node> Node* lcNode(int value) {
    if constexpr (std::is_constructible_v<Node, int>) {
        return new Node(value);
    } else {
        Node* node = new Node();
        node->val = value;
        return node;
    }
}

template <class Node> Node* lcList(const std::vector<int>& values) {
    Node* head = nullptr;
    for (size_t i = values.size(); i-- > 0;) {
        Node* node = lcNode<Node>(values[i]);
        node->next = head;
        head = node;
    }
    return head;
}

template <class Node> Node* lcTree(const std::vector<std::optional<int>>& values) {
    if (values.empty() || !values[0]) return nullptr;
    Node* root = lcNode<Node>(*values[0]);
    std::queue<Node*> parents;
    parents.push(root);
    for (size_t i = 1; i < values.size(); i += 2) {
        Node* parent = parents.front();
        parents.pop();
        parent->left = values[i] ? lcNode<Node>(*values[i]) : nullptr;
        parent->right = i + 1 < values.size() && values[i + 1] ? lcNode<Node>(*values[i + 1]) : nullptr;
        if (parent->left) parents.push(parent->left);
        if (parent->right) parents.push(parent->right);
        if (parents.empty()) break;
    }
    return root;
}

inline std::string lcQuote(const std::string& text) {
    std::string out = "\\"";
    for (unsigned char ch : text) {
        if (ch == '"' || ch == '\\\\') {
            out += '\\\\';
            out += char(ch);
        } else if (ch < 32) {
            char escaped[8];
            std::snprintf(escaped, sizeof escaped, "\\\\u%04x", unsigned(ch));
            out += escaped;
        } else {
            out += char(ch);
        }
    }
    return out + "\\"";
}

template <class Node, class = void> struct lcIsTree : std::false_type {};
template <class Node> struct lcIsTree<Node, std::void_t<decltype(std::declval<Node&>().left)>> : std::true_type {};

inline std::string lcJoin(const std::vector<std::string>& parts) {
    std::string out = "[";
    for (size_t i = 0; i < parts.size(); i++) {
        if (i) out += ",";
        out += parts[i];
    }
    return out + "]";
}

inline void lcCheckSize(size_t nodes) {
    if (nodes > kMaxNodes) throw std::runtime_error("the returned nodes form a cycle");
}

/** A value in LeetCode's output format. */
template <class T> std::string lcText(const T& value) {
    if constexpr (std::is_same_v<T, bool>) {
        return value ? "true" : "false";
    } else if constexpr (std::is_same_v<T, char>) {
        return lcQuote(std::string(1, value));
    } else if constexpr (std::is_same_v<T, std::string>) {
        return lcQuote(value);
    } else if constexpr (std::is_floating_point_v<T>) {
        std::ostringstream out;
        out << std::fixed << std::setprecision(5) << value;
        return out.str();
    } else if constexpr (std::is_integral_v<T>) {
        return std::to_string(value);
    } else if constexpr (std::is_pointer_v<T>) {
        std::vector<std::string> parts;
        if constexpr (lcIsTree<std::remove_pointer_t<T>>::value) {
            std::queue<T> nodes;
            nodes.push(value);
            size_t used = 0;
            while (!nodes.empty()) {
                T node = nodes.front();
                nodes.pop();
                parts.push_back(node ? std::to_string(node->val) : "null");
                if (!node) continue;
                used = parts.size();
                lcCheckSize(used);
                nodes.push(node->left);
                nodes.push(node->right);
            }
            parts.resize(used);
        } else {
            for (T node = value; node; node = node->next) {
                parts.push_back(std::to_string(node->val));
                lcCheckSize(parts.size());
            }
        }
        return lcJoin(parts);
    } else {
        std::vector<std::string> parts;
        for (size_t i = 0; i < value.size(); i++) parts.push_back(lcText<typename T::value_type>(value[i]));
        return lcJoin(parts);
    }
}

/** The example notation of "return k and change the array": 2, nums = [1,2,_]. */
template <class T> std::string lcPrefix(long long size, const char* name, const std::vector<T>& values) {
    std::vector<std::string> parts;
    for (size_t i = 0; i < values.size(); i++) parts.push_back((long long)i < size ? lcText<T>(values[i]) : "_");
    return std::to_string(size) + ", " + name + " = " + lcJoin(parts);
}

/** A line of its own on the output, visible at once even if the program crashes right after it. */
inline void lcLine(const std::string& text) {
    std::fflush(stdout);
    std::cout.clear();
    std::cout.write("\\n", 1);
    std::cout.write(text.data(), (std::streamsize)text.size());
    std::cout.write("\\n", 1);
    std::cout.flush();
    std::fflush(stdout);
}

}  // namespace lc_harness
`,Gs={ListNode:`struct ListNode {
    int val;
    ListNode *next;
    ListNode() : val(0), next(nullptr) {}
    ListNode(int x) : val(x), next(nullptr) {}
    ListNode(int x, ListNode *next) : val(x), next(next) {}
};
`,TreeNode:`struct TreeNode {
    int val;
    TreeNode *left;
    TreeNode *right;
    TreeNode() : val(0), left(nullptr), right(nullptr) {}
    TreeNode(int x) : val(x), left(nullptr), right(nullptr) {}
    TreeNode(int x, TreeNode *left, TreeNode *right) : val(x), left(left), right(right) {}
};
`};function _i(s){return Object.keys(Gs).filter(e=>new RegExp(`\\b${e}\\b`).test(s)).filter(e=>!new RegExp(`\\b(?:struct|class)\\s+${e}\\b[^;{()]*\\{`).test(s)).map(e=>Gs[e]).join("")}function Ri(s,e){let t=Array.isArray(e)?e:[];if(t.length!==s.params.length)throw new Error(`${s.name} takes ${s.params.length} argument(s), but this case has ${t.length}`);return s.params.map((r,n)=>{try{return ki(Ti(t[n]),ie(r.type))}catch(i){throw new Error(`${r.name} (${r.type}): ${i.message}`)}})}function Fi(s,e){let t=`solution.${s.name}(${s.params.map((a,l)=>`lcArg${l}`).join(", ")})`,r=e&&e.output||{},n=s.params[r.paramindex]?r.paramindex:0;if(s.returns==="void")return[`${t};`,`std::string answer = lc_harness::lcText(lcArg${n});`];let i=ie(s.returns),o=s.params[n]&&ie(s.params[n].type);if(r.size==="ret"&&i.kind==="int"&&o&&o.kind==="vector"){let a=JSON.stringify(s.params[n].name);return[`long long size = ${t};`,`std::string answer = lc_harness::lcPrefix(size, ${a}, lcArg${n});`]}return[`${i.cpp} result = ${t};`,"std::string answer = lc_harness::lcText(result);"]}function Di(s,e,t,r,n){let i=[...s.params.map((o,a)=>`${ie(o.type).cpp} lcArg${a} = ${t[a]};`),"Solution solution;",...Fi(s,e),`lc_harness::lcLine("${n} result ${r}\\n" + answer);`];return`static void lcCase${r}() {
${i.map(o=>`    ${o}`).join(`
`)}
}
`}function ji(s,e){return`
signed main(signed argc, char** argv) {
    void (*cases[])() = {${Array.from({length:s},(r,n)=>`lcCase${n}`).join(", ")}};
    for (signed i = argc > 1 ? std::atoi(argv[1]) : 0; i < ${s}; i++) {
        std::string number = std::to_string(i);
        lc_harness::lcLine("${e} case " + number);
        std::cerr << "\\n${e} case " << number << std::endl;
        auto start = std::chrono::steady_clock::now();
        cases[i]();
        auto spent = std::chrono::steady_clock::now() - start;
        long long ms = std::chrono::duration_cast<std::chrono::milliseconds>(spent).count();
        lc_harness::lcLine("${e} end " + number + " " + std::to_string(ms));
    }
    return 0;
}
`}function Oi(s,e,t={}){let r=t.metaData||null;if(Vs(r))return Se(Ge);let n=String(s||"").replace(/^\uFEFF/,"").replace(/\r\n/g,`
`),i=qs(n,r&&r.name||t.methodName);if(i.unsupported)return i;let{method:o}=i,a=Js(o,r);if(a)return Se(a);let l=t.delimiter||`##lc-${Si.randomBytes(12).toString("hex")}`,c=[],u=e.map(v=>{try{let g=Ri(o,v);return c.push(Di(o,r,g,c.length,l)),{number:c.length-1}}catch(g){return{error:g.message}}});if(!c.length)return{program:null,delimiter:l,method:o,cases:u};let d=Ws(n),f=ze(d),p=String(t.fileName||"solution.cpp").replace(/[\\"]/g,"\\$&");return{program:[Li,/\busing\s+namespace\s+std\s*;/.test(f)?"":`using namespace std;
`,_i(f),`#line 1 "${p}"
`,`${d}
`,`#line 1 "generated-main.cpp"
`,...c,ji(c.length,l)].join(""),delimiter:l,method:o,cases:u}}function Vs(s){return!!(s&&(s.systemdesign||s.classname))}function Hi(s,e,t){let r=new Map,n=(i,o)=>{let a=String(i||"").replace(/\r\n/g,`
`).split(new RegExp(`\\n?${t} (case|result|end) (\\d+)(?: (\\d+))?\\n`));for(let l=1;l<a.length;l+=4)o(a[l],Number(a[l+1]),a[l+2],a[l+3])};return n(s,(i,o,a,l)=>{i==="case"&&!r.has(o)&&r.set(o,{printed:l,stderr:"",finished:!1});let c=r.get(o);!c||c.finished||(i==="result"&&(c.answer=l.split(`
`)[0]),i==="end"&&Object.assign(c,{finished:!0,durationMs:Number(a)||0}))}),n(e,(i,o,a,l)=>{let c=r.get(o);c&&!c.stderr&&(c.stderr=l.trim())}),r}Qs.exports={buildHarness:Oi,findSolutionMethod:qs,hasOwnMain:Ei,isDesignProblem:Vs,removeMain:Ws,splitOutput:Hi,unsupportedReason:Js,DESIGN:Ge}});var ir=z((ma,nr)=>{"use strict";var Ks=require("node:fs/promises"),{compileAndPrepare:Bi,normalizeOutput:Ys,runCommandWithInput:Gi,runSamples:Zs}=bt(),{outputsMatch:zi}=ve(),{buildHarness:Wi,findSolutionMethod:qi,hasOwnMain:Ji,splitOutput:Vi}=St(),{parseValue:Qi}=wt(),tr=1e4,Ki=1e-5;function We(s){try{return Qi(s)}catch{return null}}function sr(s,e){if(s.kind!==e.kind)return!1;if(s.kind==="array")return s.items.length===e.items.length&&s.items.every((n,i)=>sr(n,e.items[i]));if(s.kind!=="number")return s.value===e.value;if(s.text===e.text)return!0;if(/^-?\d+$/.test(s.text)&&/^-?\d+$/.test(e.text))return BigInt(s.text)===BigInt(e.text);let[t,r]=[Number(s.text),Number(e.text)];return Math.abs(t-r)<=Ki*Math.max(1,Math.abs(r))}function rr(s,e){let t=We(s),r=We(e);return t&&r&&(t.kind===r.kind||t.kind==="array"||r.kind==="array")?sr(t,r):zi(s,e)}function Yi(s,e){let t=i=>i.kind==="array"?`[${i.items.map(t).sort().join(",")}]`:JSON.stringify(i.text??i.value??null),r=We(s),n=We(e);return!!(r&&n&&r.kind==="array"&&n.kind==="array")&&t(r)===t(n)}var Zi="Note: these are the expected values in another order. The statement accepts any order, so this answer may be right on LeetCode.";function Xs(s,e){return{input:s.input,expected:String(s.output||""),actual:"",stderr:e,exitCode:0,timedOut:!1,durationMs:0,passed:!1,skipped:!0}}function er(s,e,t,r){let n=String(s.output||""),i=e.answer??"",{finished:o}=e,a=o&&(Ys(n)===""||rr(i,n)),l=[e.stderr],c=Ys(e.printed);return c&&l.push(`Printed by your code (not part of the answer):
${c}`),!o&&!t.timedOut&&t.exitCode===0&&l.push("The program ended before the method returned."),!o&&!t.timedOut&&t.exitCode!==0&&!String(e.stderr||"").trim()&&l.push("The program crashed inside the method. A missing return statement, an index out of range or a null pointer are the usual causes."),o&&!a&&/\bany\s+order\b/i.test(r.statementText||"")&&Yi(i,n)&&l.push(Zi),{input:s.input,expected:n,actual:i,stderr:l.filter(Boolean).join(`

`),exitCode:o?0:t.exitCode,timedOut:!o&&t.timedOut,durationMs:o?e.durationMs:t.timedOut?tr:void 0,passed:a}}async function Xi(s,e,t,r){let n=new Map,i=0;for(;i<t.length;){let o=await Gi(s.runCmd,[...s.runArgs,String(i)],s.runCwd,"",tr,s.runEnv,{marker:`${e.delimiter} case `,limit:t.length-i}),a=Vi(o.stdout,o.stderr,e.delimiter);if(!a.has(i)){let c={printed:o.stdout,stderr:o.stderr.trim(),finished:!1};for(;i<t.length;i+=1)n.set(i,er(t[i],c,o,r));break}let l=!1;for(;!l&&i<t.length&&a.has(i);)n.set(i,er(t[i],a.get(i),o,r)),l=!a.get(i).finished,i+=1}return n}async function eo(s,e,t,r={},n={}){if(e!=="cpp"||!t.some(f=>f.args))return Zs(s,e,t,r,n);let i=await Ks.readFile(s,"utf8"),o=new Array(t.length),a=t.map((f,p)=>p).filter(f=>t[f].args),l=t.map((f,p)=>p).filter(f=>!t[f].args),c=qi((n.snippets||{}).cpp,null),u=Wi(i,a.map(f=>t[f].args),{metaData:n.metaData,methodName:c.method&&c.method.name,fileName:s}),d="";if(u.unsupported&&Ji(i))l=t.map((f,p)=>p),d=`Your own main() was run, because the Solution method could not be called: ${u.unsupported}.`;else if(u.unsupported){let f=`This case cannot be run in LeetCode's format: ${u.unsupported}.
Write a main() that reads the input, and choose "Edit as raw input instead" for this case.`;for(let p of a)o[p]=Xs(t[p],f)}else{let f=[];if(u.cases.forEach((p,m)=>{p.error?o[a[m]]=Xs(t[a[m]],p.error):f.push(a[m])}),u.program){let p=await Bi(s,"cpp",r,null,u.program);try{if(!p.ok)return{compiled:!1,compileError:p.error,results:[]};let m=await Xi(p,u,f.map(v=>t[v]),n);for(let[v,g]of m)o[f[v]]=g}finally{await Ks.rm(p.tempDir,{recursive:!0,force:!0}).catch(()=>{})}}}if(l.length){let f=await Zs(s,e,l.map(p=>t[p]),r,n);if(!f.compiled)return f;f.results.forEach((p,m)=>{let v=d&&t[l[m]].args;o[l[m]]=v?{...p,stderr:[p.stderr,d].filter(Boolean).join(`

`)}:p})}return{compiled:!0,compileError:"",results:o.map((f,p)=>({...f,index:p+1}))}}nr.exports={answersMatch:rr,runLeetCodeSamples:eo}});var lr=z((ga,cr)=>{"use strict";var{DESIGN:to,findSolutionMethod:so,isDesignProblem:ro,unsupportedReason:no}=St(),or={args:'LeetCode format, one value per box, e.g. [2,7,11,15], 9 or "abc". Your Solution method is called directly, no main() needed. This is C++ only: in other languages the values are sent to your program as lines of input.',rawLabel:"Input (stdin)",rawPlaceholder:"What your program reads from standard input",raw:"Sent to your program exactly as typed, so main() has to read it in this format. To have your C++ Solution method called without a main(), edit by argument instead."},Ct=s=>{let e=String(s??"").replace(/\r\n/g,`
`).trim();return e?e.split(`
`):[]};function qe(s){if(!s||s.platform!=="leetcode")return null;let e=s.metaData||null;if(ro(e))return{labels:null,reason:to};let t=(e&&e.params||[]).map(l=>String(l.name)),r=Ct(s.samples&&s.samples[0]&&s.samples[0].input),n=(s.snippets||{}).cpp;if(!n){let l=t.length?t:r.map((c,u)=>`arg${u+1}`);return{labels:l.length?l:null}}let{method:i,unsupported:o}=so(n,e&&e.name),a=o||no(i,e);return a?{labels:null,reason:a}:{labels:t.length?t:i.params.map(l=>l.name)}}function io(s){let{labels:e,reason:t}=qe(s);if(!t)return{labels:e,hints:or};let r=`Test cases in LeetCode's format cannot be run for this problem: ${t}.
The input is sent to your program exactly as typed, so write a main() that reads it.`;return{labels:null,hints:{...or,raw:r}}}function xt(s,e){let{labels:t}=qe(s);return e.map(r=>{let n=Array.isArray(r&&r.args)?r.args.map(l=>String(l??"")):[],i=String(r&&r.raw||""),o=r&&r.mode==="args"?"args":"raw",a=t?n:[];if(o==="args"&&!t)o="raw",i=n.join(`
`);else if(o==="args")a=t.map((l,c)=>n[c]||"");else if(t&&n.length!==t.length){let l=Ct(i);a=l.length===t.length?l:[]}return{mode:o,args:a,raw:i,expected:String(r&&r.expected||""),custom:!!(r&&r.custom)}})}function oo(s){let{labels:e}=qe(s),t=Array.isArray(s.samples)?s.samples:[];if(!t.length)return xt(s,[{mode:e?"args":"raw",custom:!0}]);let r=t.map(n=>{let i=String(n&&n.input||""),o=Ct(i),a=e&&o.length===e.length;return{mode:a?"args":"raw",args:a?o:[],raw:i,expected:n&&n.output}});return xt(s,r)}var ar=s=>s.join(`
`);function ao(s){return s.mode!=="args"?{input:s.raw,output:s.expected}:{input:ar(s.args),output:s.expected,args:s.args}}cr.exports={lcFormat:qe,lcCasesView:io,lcSanitizeCases:xt,lcDefaultCases:oo,lcArgsToRaw:ar,lcCaseToSample:ao}});var fr=z((ha,dr)=>{"use strict";var{argsToStdin:co}=Ae(),lo={args:"Type each value the way the examples show it, e.g. 5, [1, 2, 3] or abc.",rawLabel:"Raw input (stdin)",rawPlaceholder:"One test case, as the judge reads it",raw:"One test case exactly as the judge reads it: each argument on its own line, arrays as space-separated values. GfG's driver gets the number of test cases automatically; a main() you wrote yourself reads exactly this text."},uo="This example could not be converted to the judge's input format automatically. Fill in the argument boxes for this case and run it again.";function fo(s){let e=s.inputFormat,t=()=>e?e.labels.map(()=>""):[],r=(s.samples||[]).map(n=>({mode:e?"args":"raw",args:e&&Array.isArray(n.args)?n.args.map(String):t(),raw:n.input||"",expected:n.output||"",display:n.display||""}));if(!r.length&&s.defaultCase){let{args:n,stdin:i}=s.defaultCase,o=!!(e&&Array.isArray(n));r.push({mode:o?"args":"raw",args:o?n.map(String):t(),raw:i||"",expected:""})}return r.length||r.push({mode:e?"args":"raw",args:t(),raw:"",expected:"",custom:!0}),ur(s,r)}function ur(s,e){let t=s.inputFormat;return e.map(r=>{let n=Array.isArray(r?.args)?r.args:[];return{mode:r?.mode==="args"&&t?"args":"raw",args:t?t.labels.map((i,o)=>String(n[o]??"")):[],raw:String(r?.raw??""),expected:String(r?.expected??""),display:r?.display?String(r.display):"",custom:!!r?.custom}})}function po(s,e){let t=s.inputFormat;return e.mode!=="args"||!t?{input:e.raw,output:e.expected}:!(t.datatypes.every(n=>/^(STRING|CHAR|CHARACTER)$/i.test(n||""))&&!!(e.display||e.expected.trim()))&&e.args.every(n=>n.trim()==="")?{input:"",output:e.expected,skipReason:uo}:{input:co(e.args,t),output:e.expected,judgeCase:!0}}dr.exports={GFG_CASE_HINTS:lo,gfgDefaultCases:fo,gfgSanitizeCases:ur,gfgCaseToSample:po}});var Tr=z((Aa,Cr)=>{"use strict";var ee=require("vscode"),At="tufStriver.leetcodeSession",Mt="tufStriver.leetcodeCsrf",wr={cpp:"cpp",java:"java",python:"python3",javascript:"javascript",c:"c"};function Sr(s){let e=String(s||"").trim();if(!e)return{session:"",csrf:""};let t=/(?:^|;\s*)LEETCODE_SESSION=([^;\s]+)/i.exec(e),r=/(?:^|;\s*)csrftoken=([^;\s]+)/i.exec(e);return t?{session:t[1].trim(),csrf:r?r[1].trim():""}:{session:e,csrf:""}}async function ko(s){let e=await fetch("https://leetcode.com/graphql",{method:"POST",headers:{"Content-Type":"application/json","User-Agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64)",Referer:"https://leetcode.com/",...s?{Cookie:`LEETCODE_SESSION=${s}`}:{}},body:JSON.stringify({query:"query { userStatus { username isSignedIn } }"})}),t=typeof e.headers.getSetCookie=="function"?e.headers.getSetCookie():[e.headers.get("set-cookie")||""],r="";for(let o of t){let a=/csrftoken=([^;\s]+)/i.exec(String(o));if(a){r=a[1].trim();break}}let n="",i=!1;try{let o=await e.json();n=o?.data?.userStatus?.username||"",i=!!o?.data?.userStatus?.isSignedIn}catch{}return{csrf:r,username:n,isSignedIn:i}}async function xr(s){let e=await s.get(At)||"",t=await s.get(Mt)||"";return{session:e,csrf:t}}async function Po(s){let e=await ee.window.showQuickPick([{label:"$(key) Paste LEETCODE_SESSION / Cookie Header",detail:"Copy LEETCODE_SESSION (or full Cookie) from DevTools -> Application -> Cookies -> https://leetcode.com",value:"paste"},{label:"$(globe) Open leetcode.com in Browser First",detail:"Opens https://leetcode.com so you can sign in and copy LEETCODE_SESSION",value:"open"}],{placeHolder:"Sign in to LeetCode to enable direct Submit"});if(!e)return null;e.value==="open"&&await ee.env.openExternal(ee.Uri.parse("https://leetcode.com/accounts/login/"));let t=await ee.window.showInputBox({prompt:"Paste your LEETCODE_SESSION value (or full Cookie header from leetcode.com)",placeHolder:"eyJ0eXAiOiJKV1QiLCJhbGciOi... or LEETCODE_SESSION=...; csrftoken=...",password:!0,ignoreFocusOut:!0});if(!t||!t.trim())return null;let r=Sr(t);if(!r.session)return ee.window.showErrorMessage("TUF Striver: Invalid LEETCODE_SESSION cookie."),null;let n=await ko(r.session),i=r.csrf||n.csrf;if(i)r.csrf=i;else{let a=await ee.window.showInputBox({prompt:"Optional: paste csrftoken cookie from leetcode.com",ignoreFocusOut:!0});if(!a)return null;r.csrf=a.trim()}await s.store(At,r.session),await s.store(Mt,r.csrf);let o=n.isSignedIn&&n.username?`Signed in to LeetCode as ${n.username}.`:"Saved LeetCode session cookies.";return ee.window.showInformationMessage(`TUF Striver: ${o}`),{session:r.session,csrf:r.csrf,username:n.username}}async function Io(s){await s.delete(At),await s.delete(Mt),ee.window.showInformationMessage("TUF Striver: Signed out from LeetCode.")}function Et(s,e){let t=String(e?.state||"").toUpperCase(),r=e?.status_msg||t||"Pending",n=Number(e?.status_code??0),i=e?.total_correct??null,o=e?.total_testcases??null;return{submissionId:String(s),state:t,statusCode:n,statusMsg:r,accepted:r==="Accepted"||n===10,runSuccess:!!e?.run_success,runtimeDisplay:e?.status_runtime||"",runtimePercentile:typeof e?.runtime_percentile=="number"?Math.round(e.runtime_percentile*10)/10:null,memoryDisplay:e?.status_memory||"",memoryPercentile:typeof e?.memory_percentile=="number"?Math.round(e.memory_percentile*10)/10:null,totalCorrect:i,totalTestcases:o,compileError:e?.full_compile_error||e?.compile_error||"",runtimeError:e?.full_runtime_error||e?.runtime_error||"",lastTestcase:e?.last_testcase||"",expectedOutput:e?.expected_output||"",codeOutput:e?.code_output||"",url:`https://leetcode.com/submissions/detail/${s}/`}}async function Eo({slug:s,questionId:e,language:t,code:r,secrets:n,fetchImpl:i=fetch,sleepImpl:o}){let a=wr[t]||"cpp",l=await xr(n);if(!l.session||!l.csrf){let g=new Error("LeetCode authentication required.");throw g.code="AUTH_REQUIRED",g}let c=`https://leetcode.com/problems/${encodeURIComponent(s)}/submit/`,u=await i(c,{method:"POST",headers:{"Content-Type":"application/json","User-Agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64)",Origin:"https://leetcode.com",Referer:`https://leetcode.com/problems/${s}/`,"x-csrftoken":l.csrf,Cookie:`LEETCODE_SESSION=${l.session}; csrftoken=${l.csrf}`},body:JSON.stringify({lang:a,question_id:String(e),typed_code:r})});if(u.status===401||u.status===403){let g=new Error(`LeetCode session rejected (HTTP ${u.status}). Please sign in again.`);throw g.code="AUTH_REQUIRED",g}let d=await u.text();if(!u.ok)throw new Error(`LeetCode submit failed (HTTP ${u.status}): ${d.slice(0,220)}`);let f;try{f=JSON.parse(d)}catch{throw new Error(`Unexpected response from LeetCode submit: ${d.slice(0,180)}`)}let p=f.submission_id??f.submissionId;if(!p)throw new Error(f.error||"LeetCode did not return a submission_id.");let m=o||(g=>new Promise(C=>setTimeout(C,g))),v=`https://leetcode.com/submissions/detail/${encodeURIComponent(p)}/check/`;for(let g=0;g<30;g+=1){g>0&&await m(1e3);let C=await i(v,{method:"GET",headers:{"User-Agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64)",Referer:`https://leetcode.com/problems/${s}/`,"x-csrftoken":l.csrf,Cookie:`LEETCODE_SESSION=${l.session}; csrftoken=${l.csrf}`}});if(!C.ok)continue;let P=await C.json(),H=String(P?.state||"").toUpperCase();if(H!=="PENDING"&&H!=="STARTED")return Et(p,P)}return Et(p,{state:"PENDING",status_msg:"Submission queued on LeetCode (check link)"})}Cr.exports={LEETCODE_LANG_MAP:wr,parseCookieInput:Sr,getLeetCodeCredentials:xr,signInToLeetCode:Po,signOutFromLeetCode:Io,submitSolutionToLeetCode:Eo,normalizeCheckResult:Et}});var Nt=z((Ma,_r)=>{"use strict";var ke=require("fs"),Ao=require("os"),de=require("path"),kr="dsa-paste",Pr=de.join(Ao.homedir(),".dsa-practice","browser-helper"),Ir=process.platform==="win32"?2e3:100*1024;function Er(s,e){let t=JSON.stringify({v:1,code:String(s),lang:String(e||"")});return Buffer.from(t,"utf8").toString("base64").replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"")}function Mo(s){let e=String(s).replace(/-/g,"+").replace(/_/g,"/");return JSON.parse(Buffer.from(e,"base64").toString("utf8"))}function Ar(s,e,t,r=Ir){let i=`${String(s).replace(/#.*$/,"")}#${kr}=${Er(e,t)}`;return i.length<=r?i:null}function Mr(s,e){let t=e.indexOf("#");return t<0?s.Uri.parse(e):s.Uri.parse(e.slice(0,t)).with({fragment:e.slice(t+1)})}function Nr(s,e){let t=String(s||"0").split(".").map(n=>parseInt(n,10)||0),r=String(e||"0").split(".").map(n=>parseInt(n,10)||0);for(let n=0;n<Math.max(t.length,r.length);n+=1){let i=(t[n]||0)-(r[n]||0);if(i!==0)return i>0?1:-1}return 0}function $r(s){try{return JSON.parse(ke.readFileSync(de.join(s,"manifest.json"),"utf8")).version||null}catch{return null}}function Ur(s,e=Pr){let t=$r(s);if(!t)throw new Error(`The browser helper is missing from this extension (${s}).`);let r=$r(e),n=!r||Nr(t,r)>0;if(n){ke.mkdirSync(e,{recursive:!0});for(let i of ke.readdirSync(s)){let o=de.join(s,i);ke.statSync(o).isFile()&&ke.copyFileSync(o,de.join(e,i))}}return{targetDir:e,version:n?t:r,copied:n}}async function Lr(s,e,t){let r;try{r=Ur(de.join(e.extensionPath,"browser-helper"))}catch(o){return s.window.showErrorMessage(`${t}: ${o.message}`),null}await s.env.clipboard.writeText(r.targetDir);let n=`Browser auto-paste setup (once per browser, works for LeetCode, GfG, TUF and Codeforces):

1. In your browser open brave://extensions (or chrome://extensions / edge://extensions).
2. Turn on "Developer mode" (top right).
3. Click "Load unpacked" and choose this folder:
   ${r.targetDir}

The folder path is on your clipboard. The helper only puts your code into the site's editor; it never submits anything.`;if(await s.window.showInformationMessage(n,{modal:!0},"Open the folder")==="Open the folder")try{await s.commands.executeCommand("revealFileInOS",s.Uri.file(de.join(r.targetDir,"manifest.json")))}catch{await s.env.openExternal(s.Uri.file(r.targetDir))}return r}async function No(s,e,t){let{url:r,code:n,language:i,siteName:o,configSection:a,commandPrefix:l,label:c}=t,u=typeof n=="string"&&n.trim()!=="";u&&await s.env.clipboard.writeText(n);let d=s.workspace.getConfiguration(a).get("autoPasteInBrowser",!0)!==!1,f=t.paste!==!1,p=u&&d&&f?Ar(r,n,i):null,m=await s.env.openExternal(Mr(s,p||r)),v=`${l}.pasteHelperHintShown`;if(!u)s.window.showInformationMessage(`${c}: opened ${o}. Open the solution file first to send your code along.`);else if(p&&!e.globalState.get(v))await e.globalState.update(v,!0),s.window.showInformationMessage(`${c}: code copied and ${o} opened. To have it pasted into the site's editor automatically, set up the browser helper once.`,"Set up auto-paste").then(g=>{g==="Set up auto-paste"&&s.commands.executeCommand(`${l}.setupBrowserHelper`)});else if(p)s.window.showInformationMessage(`${c}: code copied and ${o} opened. The browser helper pastes it; otherwise paste from the clipboard.`);else{let g=d?f?" (too long to send to the browser helper)":` (${t.noPasteReason||"not sent to the browser helper"})`:"";s.window.showInformationMessage(`${c}: code copied${g}. Paste it into the ${o} editor.`)}return{opened:!!m,copied:u,fragmentSent:!!p}}function Uo(s,e,t,r){return s.commands.registerCommand(`${t}.setupBrowserHelper`,()=>Lr(s,e,r))}_r.exports={FRAGMENT_KEY:kr,HELPER_HOME:Pr,MAX_URL_LENGTH:Ir,encodePayload:Er,decodePayload:Mo,buildPasteUrl:Ar,toExternalUri:Mr,compareVersions:Nr,installHelperFiles:Ur,setupBrowserHelper:Lr,openOnSite:No,registerSetupCommand:Uo}});var Zo={};zr(Zo,{activate:()=>Ko,deactivate:()=>Yo});module.exports=Wr(Zo);var w=k(require("vscode"));var R=k(require("fs")),Fr=k(require("https")),O=k(require("path")),h=k(require("vscode"));var ae=k(require("fs")),L=k(require("path")),{parseUrlInfo:Pn}=rt();function In(s){let e=String(s||"").trim().toLowerCase();return e==="school"||e==="basic"||e==="easy"?"Easy":e==="hard"?"Hard":"Medium"}function ce(s,e){let t=String(s?.[`${e}Url`]||"").trim();return t?Pn(t).slug||"":String(s?.[`${e}Slug`]||"").trim()}function nt(s,e,t,r,n,i=null,o=null){let a=s.id&&String(s.id).trim()||String(s.title||`problem-${r}-${e+1}`).toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");return{id:a,tufId:s.tufId||null,title:String(s.title||a).trim(),difficulty:In(s.difficulty),itemType:String(s.itemType||"practice"),duration:String(s.duration||"").trim(),url:String(s.url||s.leetcodeUrl||s.gfgUrl||s.csesUrl||s.codeforcesUrl||s.tufUrl||"").trim(),tufUrl:String(s.tufUrl||"").trim(),leetcodeUrl:String(s.leetcodeUrl||"").trim(),leetcodeSlug:String(s.leetcodeSlug||"").trim(),leetcodeId:String(s.leetcodeId||"").trim(),leetcodeQuestionId:String(s.leetcodeQuestionId||"").trim(),gfgUrl:String(s.gfgUrl||"").trim(),gfgSlug:String(s.gfgSlug||"").trim(),csesUrl:String(s.csesUrl||"").trim(),codeforcesUrl:String(s.codeforcesUrl||"").trim(),contestId:s.contestId??null,problemIndex:String(s.problemIndex||"").trim(),rating:s.rating??null,blogUrl:String(s.blogUrl||"").trim(),youtubeUrl:String(s.youtubeUrl||"").trim(),isPremium:!!s.isPremium,isTrial:!!s.isTrial,topic:s.topic?String(s.topic).trim():o||n,topicTags:Array.isArray(s.topicTags)?s.topicTags:[],patternTags:Array.isArray(s.patternTags)?s.patternTags:[],sheetType:t,stepNumber:r,groupName:n,subtopicNumber:i,subtopicName:o,orderIndex:e+1}}function Ne(s,e){if(!ae.existsSync(s))return[];let t=JSON.parse(ae.readFileSync(s,"utf8"));return Array.isArray(t)?t.map((r,n)=>{let i=typeof r.step=="number"?r.step:n+1,o=String(r.name||`Topic ${i}`).trim(),a=[],l=[];if(Array.isArray(r.subtopics)&&r.subtopics.length>0)for(let c=0;c<r.subtopics.length;c++){let u=r.subtopics[c],d=typeof u.step=="number"?u.step:c+1,f=String(u.name||`Subtopic ${d}`).trim(),p=(Array.isArray(u.questions)?u.questions:[]).map((m,v)=>nt(m,v,e,i,o,d,f));l.push(...p),a.push({sheetType:e,stepNumber:i,groupName:o,subtopicNumber:d,subtopicName:f,questions:p})}else{let c=(Array.isArray(r.questions)?r.questions:[]).map((u,d)=>nt(u,d,e,i,o));l.push(...c)}return{sheetType:e,stepNumber:i,groupName:o,subtopics:a,questions:l}}):[]}function En(s,e){if(!e||typeof e!="object")return;let t={};e.leetcodeUrl&&!s.leetcodeUrl&&(s.leetcodeUrl=String(e.leetcodeUrl).trim(),s.leetcodeSlug=ce(e,"leetcode"),s.leetcodeId=String(e.leetcodeId||"").trim(),s.leetcodeQuestionId=String(e.leetcodeQuestionId||"").trim(),t.leetcode=!0),e.gfgUrl&&!s.gfgUrl&&(s.gfgUrl=String(e.gfgUrl).trim(),s.gfgSlug=ce(e,"gfg"),t.gfg=!0),!(!t.leetcode&&!t.gfg)&&(s.crossLinked=t,s.url||(s.url=s.leetcodeUrl||s.gfgUrl))}function Yt(s){let e=s?.crossLinked;if(!e||!e.leetcode&&!e.gfg||!(!!(s.leetcodeUrl&&!e.leetcode)||!!(s.gfgUrl&&!e.gfg)||!!s.csesUrl||!!s.codeforcesUrl))return s;let r={...s};return e.leetcode&&(r.leetcodeUrl="",r.leetcodeSlug="",r.leetcodeId="",r.leetcodeQuestionId=""),e.gfg&&(r.gfgUrl="",r.gfgSlug=""),r}var it=class{a2zGroups=[];sdeGroups=[];planlyMarkGroups=[];patternMasteryGroups=[];a2zSuggestedGroups=[];allSuggestedProblems=[];initialize(e){let t=L.join(e,"data");this.a2zGroups=Ne(L.join(t,"a2zSheet.json"),"a2z"),this.sdeGroups=Ne(L.join(t,"sdeSheet.json"),"sde"),this.planlyMarkGroups=Ne(L.join(t,"planlyMarkSheet.json"),"planly-mark"),this.patternMasteryGroups=Ne(L.join(t,"patternMasterySheet.json"),"pattern-mastery");let r={};try{r=JSON.parse(ae.readFileSync(L.join(t,"crossLinks.json"),"utf8"))}catch{r={}}for(let i of this.getPrimaryProblems())Object.prototype.hasOwnProperty.call(r,i.id)&&En(i,r[i.id]);let n={};try{n=JSON.parse(ae.readFileSync(L.join(t,"a2zSuggestions.json"),"utf8"))}catch{n={}}this.buildSuggestedGroups(n)}buildSuggestedGroups(e){if(this.a2zSuggestedGroups=[],this.allSuggestedProblems=[],!e||Object.keys(e).length===0)return;let t={Easy:0,Medium:1,Hard:2},r=(i,o,a)=>{let l=e[i.id];if(!Array.isArray(l)||l.length===0)return null;let c=l.map((u,d)=>{let f=nt({...u,topic:i.subtopicName||a,patternTags:[...i.patternTags||[],`From A2Z: ${i.title}`]},d,"a2z-suggested",i.stepNumber,a,i.subtopicNumber??null,i.subtopicName??null);return f.parentId=i.id,f.parentTitle=i.title,f});return{...i,orderIndex:o+1,suggestions:c}},n=i=>{let o=[...i].sort((a,l)=>t[a.difficulty]-t[l.difficulty]);return o.forEach((a,l)=>a.orderIndex=l+1),o};for(let i of this.a2zGroups){let o=[],a=[];if(i.subtopics.length>0)for(let l of i.subtopics){let c=n(l.questions.map((u,d)=>r(u,d,i.groupName)).filter(u=>!!u));c.length>0&&(o.push(...c),a.push({...l,sheetType:"a2z-suggested",anchors:c}))}else o=n(i.questions.map((l,c)=>r(l,c,i.groupName)).filter(l=>!!l));if(o.length>0){for(let l of o)this.allSuggestedProblems.push(...l.suggestions);this.a2zSuggestedGroups.push({sheetType:"a2z-suggested",stepNumber:i.stepNumber,groupName:i.groupName,subtopics:a,questions:[],anchors:o})}}}getAllGroups(){return[...this.a2zGroups,...this.sdeGroups,...this.planlyMarkGroups,...this.patternMasteryGroups]}getPrimaryProblems(){let e=[];for(let t of this.getAllGroups())e.push(...t.questions);return e}getAllProblems(){return[...this.getPrimaryProblems(),...this.allSuggestedProblems]}findProblemById(e){if(!e)return null;for(let t of this.getAllGroups()){let r=t.questions.find(n=>n.id===e);if(r)return r}return this.allSuggestedProblems.find(t=>t.id===e)||null}findProblemByFilePath(e){if(!e)return null;let t=L.resolve(e).toLowerCase(),r=L.basename(e,L.extname(e)).toLowerCase(),n=this.getAllProblems(),i=[["suggested practice","a2z-suggested"],["sde sheet","sde"],["pattern mastery","pattern-mastery"],["planly mark","planly-mark"],["planly","planly-mark"],["mark","planly-mark"],["a2z","a2z"]];for(let[o,a]of i)if(t.includes(`${L.sep}${o}${L.sep}`)){let l=n.find(c=>c.sheetType===a&&c.id.toLowerCase()===r);if(l)return l}return n.find(o=>o.id.toLowerCase()===r)||null}applyCustomMatch(e,t){if(!(!e||!t))for(let r of this.getAllProblems())r.id===e&&(t.leetcodeUrl&&r.crossLinked?.leetcode&&(r.crossLinked={...r.crossLinked,leetcode:!1},r.leetcodeSlug="",r.leetcodeId="",r.leetcodeQuestionId=""),t.gfgUrl&&r.crossLinked?.gfg&&(r.crossLinked={...r.crossLinked,gfg:!1},r.gfgSlug=""),t.leetcodeUrl&&(r.leetcodeUrl=t.leetcodeUrl),t.leetcodeSlug&&(r.leetcodeSlug=t.leetcodeSlug),t.leetcodeId&&(r.leetcodeId=String(t.leetcodeId)),t.leetcodeQuestionId&&(r.leetcodeQuestionId=String(t.leetcodeQuestionId)),t.gfgUrl&&(r.gfgUrl=t.gfgUrl),t.gfgSlug&&(r.gfgSlug=t.gfgSlug),t.codeforcesUrl&&(r.codeforcesUrl=t.codeforcesUrl),t.contestId&&(r.contestId=t.contestId),t.problemIndex&&(r.problemIndex=String(t.problemIndex)),t.rating&&(r.rating=t.rating),Array.isArray(t.topicTags)&&t.topicTags.length>0&&(r.topicTags=Array.from(new Set([...r.topicTags||[],...t.topicTags]))))}getAvailableTags(){let e=new Map,t=new Set;for(let r of this.getAllProblems()){if(t.has(r.id))continue;t.add(r.id);let n=new Set([...r.topicTags||[],...r.patternTags||[]]);for(let i of n){let o=String(i||"").trim();o&&e.set(o,(e.get(o)||0)+1)}}return Array.from(e.entries()).sort((r,n)=>n[1]-r[1]||r[0].localeCompare(n[0])).map(([r,n])=>({tag:r,count:n}))}},S=new it;var Le=k(require("path")),b=k(require("vscode"));var F=k(require("fs")),Y=k(require("path"));function Zt(s,e){try{if(!F.existsSync(s))return e;let t=JSON.parse(F.readFileSync(s,"utf8"));return t&&typeof t=="object"?t:e}catch{return e}}function he(s,e){F.mkdirSync(Y.dirname(s),{recursive:!0});let t=JSON.stringify(e,null,2),r=`${s}.${process.pid}.${Date.now()}.tmp`;try{F.writeFileSync(r,t,"utf8"),F.renameSync(r,s)}catch{F.writeFileSync(s,t,"utf8");try{F.existsSync(r)&&F.unlinkSync(r)}catch{}}}var ot=class{context;progressFile="";cacheFile="";progressData=null;cacheData=null;initialize(e){this.context=e;let t=e.globalStorageUri.fsPath;F.mkdirSync(t,{recursive:!0}),this.progressFile=Y.join(t,"tuf-striver-progress.json"),this.cacheFile=Y.join(t,"tuf-striver-cache.json")}getExtensionUri(){return this.context.extensionUri}getExtensionPath(){return this.context.extensionPath}getSecrets(){return this.context.secrets}ensureProgress(){if(!this.progressData){let e=Zt(this.progressFile,{statuses:{},favorites:{}});this.progressData={statuses:e.statuses&&typeof e.statuses=="object"?e.statuses:{},favorites:e.favorites&&typeof e.favorites=="object"?e.favorites:{}}}return this.progressData}ensureCache(){if(!this.cacheData){let e=Zt(this.cacheFile,{problems:{},customMatches:{}});this.cacheData={problems:e.problems&&typeof e.problems=="object"?e.problems:{},customMatches:e.customMatches&&typeof e.customMatches=="object"?e.customMatches:{}}}return this.cacheData}getStatus(e){return this.ensureProgress().statuses[e]||"unsolved"}getAllStatuses(){return{...this.ensureProgress().statuses}}async setStatus(e,t){let r=this.ensureProgress();!t||t==="unsolved"?delete r.statuses[e]:r.statuses[e]=t,he(this.progressFile,r)}getAllFavorites(){return{...this.ensureProgress().favorites}}isFavorite(e){return!!this.ensureProgress().favorites[e]}async setFavorite(e,t){let r=this.ensureProgress();t?r.favorites[e.id]={title:e.title,sheetType:e.sheetType||"",stepNumber:e.stepNumber||null,subtopicNumber:e.subtopicNumber??null,addedAt:Date.now()}:delete r.favorites[e.id],he(this.progressFile,r)}getAllCustomMatches(){return{...this.ensureCache().customMatches}}getCustomMatch(e){return this.ensureCache().customMatches[e]||null}async setCustomMatch(e,t){let r=this.ensureCache();t?r.customMatches[e]={...t,updatedAt:Date.now()}:delete r.customMatches[e],he(this.cacheFile,r)}getProblem(e){return this.ensureCache().problems[e]||null}async setProblem(e,t){let r=this.ensureCache();return r.problems[e]={...t,cachedAt:Date.now()},he(this.cacheFile,r),r.problems[e]}async clearProblemCache(){let e=this.ensureCache();e.problems={},he(this.cacheFile,e)}asFetcherCacheStore(){return{getProblem:async e=>this.getProblem(e),setProblem:async(e,t)=>this.setProblem(e,t)}}getSavedCases(e){return(this.context.globalState.get("tuf.cases")??{})[e]??null}async saveCases(e,t){let r={...this.context.globalState.get("tuf.cases")??{}};t==null?delete r[e]:r[e]=t,await this.context.globalState.update("tuf.cases",r)}getFileProblemId(e){let t=Y.resolve(e).toLowerCase();return(this.context.globalState.get("tuf.fileProblemMap")??{})[t]??null}async setFileProblemMapping(e,t){let r=Y.resolve(e).toLowerCase(),n={...this.context.globalState.get("tuf.fileProblemMap")??{}};n[r]=t,await this.context.globalState.update("tuf.fileProblemMap",n)}},y=new ot;var Ue={Easy:1,Medium:2,Hard:3},Xt=new Set(["a2z","planly-mark","pattern-mastery"]),An=new Set(["planly-mark","pattern-mastery"]),_=class extends b.TreeItem{kind;sheetType;group;subtopic;anchor;problems;problem;difficultyBucket;filteredCount;constructor(e){super(e.label,e.collapsibleState),this.kind=e.kind,this.sheetType=e.sheetType,this.group=e.group,this.subtopic=e.subtopic,this.anchor=e.anchor,this.problems=e.problems,this.problem=e.problem,this.difficultyBucket=e.difficultyBucket,this.filteredCount=e.filteredCount,e.description!==void 0&&(this.description=e.description),e.tooltip!==void 0&&(this.tooltip=e.tooltip),e.iconPath!==void 0&&(this.iconPath=e.iconPath),e.command!==void 0&&(this.command=e.command),e.contextValue!==void 0&&(this.contextValue=e.contextValue),e.resourceUri!==void 0&&(this.resourceUri=e.resourceUri)}};function se(s,e){let t=s.slice();switch(e){case"Difficulty (Easy -> Hard)":return t.sort((r,n)=>{let i=Ue[r.difficulty]-Ue[n.difficulty];return i!==0?i:r.title.localeCompare(n.title)});case"Difficulty (Hard -> Easy)":return t.sort((r,n)=>{let i=Ue[n.difficulty]-Ue[r.difficulty];return i!==0?i:r.title.localeCompare(n.title)});case"Name (A -> Z)":return t.sort((r,n)=>r.title.localeCompare(n.title));case"Default":default:return t}}var at=class{_onDidChangeTreeData=new b.EventEmitter;onDidChangeTreeData=this._onDidChangeTreeData.event;context=null;searchQuery="";difficultyFilter="All";tagFilter="All";initialize(e){this.context=e}refresh(){this._onDidChangeTreeData.fire(void 0)}setSearchQuery(e){this.searchQuery=String(e||"").trim(),this.refresh()}setDifficultyFilter(e){this.difficultyFilter=e||"All",this.refresh()}setTagFilter(e){this.tagFilter=e||"All",this.refresh()}clearFilters(){this.searchQuery="",this.difficultyFilter="All",this.tagFilter="All",this.refresh()}matchesFilter(e,t,r){let n=t[e.id]||"unsolved";if(r&&n==="solved"||this.difficultyFilter!=="All"&&e.difficulty!==this.difficultyFilter)return!1;if(this.tagFilter&&this.tagFilter!=="All"){let i=this.tagFilter.toLowerCase();if(![...e.topicTags||[],...e.patternTags||[]].map(a=>a.toLowerCase()).includes(i))return!1}if(this.searchQuery){let i=this.searchQuery.toLowerCase(),o=[...e.topicTags||[],...e.patternTags||[]].join(" ");if(!`${e.title} ${e.id} ${e.parentTitle||""} ${e.leetcodeId||""} ${ce(e,"leetcode")} ${e.groupName} ${e.subtopicName||""} ${e.topic} ${o}`.toLowerCase().includes(i))return!1}return!0}matchesSuggestionFilter(e,t){return(t[e.id]||"unsolved")==="solved"?!1:this.matchesFilter(e,t,!1)}getTreeItem(e){return e}getChildren(e){let t=b.workspace.getConfiguration("tuf"),r=!!t.get("hideSolved",!1),n=t.get("problems.sortStrategy","Default"),i=y.getAllStatuses(),o=y.getAllFavorites();if(!e){let a=S.planlyMarkGroups.reduce((u,d)=>u+d.questions.length,0),l=S.patternMasteryGroups.reduce((u,d)=>u+d.questions.length,0),c=[this.makeFavoritesNode(o),this.makeSheetNode("a2z",`1. Striver's A2Z DSA Sheet (${S.a2zGroups.length} Steps)`,S.a2zGroups,i,r),this.makeSheetNode("sde",`2. Striver's SDE Sheet (${S.sdeGroups.length} Topics)`,S.sdeGroups,i,r),this.makeSheetNode("planly-mark",`3. Planly (${a} Items)`,S.planlyMarkGroups,i,r),this.makeSheetNode("pattern-mastery",`4. Pattern Mastery (${l} Items)`,S.patternMasteryGroups,i,r)];return S.a2zSuggestedGroups.length>0&&c.push(this.makeSuggestedSheetNode(`5. Suggested Practice A2Z (${S.a2zSuggestedGroups.length} Steps)`,S.a2zSuggestedGroups,i)),c.push(new _({kind:"by-difficulty-root",label:"By Difficulty",description:"Easy / Medium / Hard",collapsibleState:b.TreeItemCollapsibleState.Collapsed,iconPath:new b.ThemeIcon("layers"),contextValue:"by-difficulty-root"})),c}if(e.kind==="by-difficulty-root"){let a=new Set,l=S.getPrimaryProblems().filter(c=>a.has(c.id)?!1:(a.add(c.id),this.matchesFilter(c,i,r)));return["Easy","Medium","Hard"].map(c=>{let u=l.filter(d=>d.difficulty===c);return new _({kind:"by-difficulty-leaf",difficultyBucket:c,problems:u,label:c,description:`${u.length}`,collapsibleState:b.TreeItemCollapsibleState.Collapsed,iconPath:b.ThemeIcon.Folder,contextValue:"difficulty-bucket",resourceUri:b.Uri.from({scheme:"tuf",authority:"group",path:`/difficulty/${c}`,query:`difficulty=${c}`})})})}if(e.kind==="by-difficulty-leaf"&&e.problems)return se(e.problems,n).map((a,l)=>this.makeProblemNode(a,l+1,i,o));if(e.kind==="favorites"){let a=S.getAllProblems(),l=Object.entries(o).sort((c,u)=>(c[1].addedAt||0)-(u[1].addedAt||0)).map(([c,u])=>{let d=a.filter(p=>p.id===c),f=d.filter(p=>p.sheetType===u.sheetType);return f.find(p=>p.stepNumber===u.stepNumber&&(p.subtopicNumber??null)===(u.subtopicNumber??null))||f[0]||d[0]}).filter(c=>!!c).filter(c=>this.matchesFilter(c,i,r));return l.length?se(l,n).map((c,u)=>this.makeProblemNode(c,u+1,i,o,!0)):[new _({kind:"message",label:"No favourites yet \u2014 click \u2605 next to a problem",collapsibleState:b.TreeItemCollapsibleState.None,iconPath:new b.ThemeIcon("star-empty"),contextValue:"message"})]}if(e.kind==="sheet"&&e.sheetType){let a=this.getGroupsForSheet(e.sheetType);if(An.has(e.sheetType)){let l=[];for(let c of a)for(let u of c.questions)this.matchesFilter(u,i,r)&&l.push(u);return se(l,n).map(c=>this.makeProblemNode(c,c.orderIndex,i,o))}return a.map(l=>this.makeGroupNode(l,i,r)).filter(l=>(l.filteredCount||0)>0)}if(e.kind==="group"&&e.group){let a=e.group;if(a.subtopics.length>0)return a.subtopics.map(c=>this.makeSubtopicNode(c,i,r)).filter(c=>(c.filteredCount||0)>0);let l=a.questions.filter(c=>this.matchesFilter(c,i,r));return Xt.has(a.sheetType)?se(l,n).map(c=>this.makeProblemNode(c,c.orderIndex,i,o)):["Easy","Medium","Hard"].map(c=>this.makeDifficultyBucketNode(l,c,i)).filter(c=>(c.problems?.length||0)>0)}if(e.kind==="subtopic"&&e.subtopic){let a=e.subtopic,l=a.questions.filter(c=>this.matchesFilter(c,i,r));return Xt.has(a.sheetType)?se(l,n).map(c=>this.makeProblemNode(c,c.orderIndex,i,o)):["Easy","Medium","Hard"].map(c=>this.makeDifficultyBucketNode(l,c,i)).filter(c=>(c.problems?.length||0)>0)}if(e.kind==="difficulty-bucket"&&e.problems)return se(e.problems,n).map((a,l)=>this.makeProblemNode(a,l+1,i,o));if(e.kind==="suggested-sheet")return S.a2zSuggestedGroups.map(a=>this.makeSuggestedStepNode(a,i)).filter(a=>(a.filteredCount||0)>0);if(e.kind==="suggested-group"&&e.group){let a=e.group;return a.subtopics.length>0?a.subtopics.map(l=>this.makeSuggestedSubtopicNode(l,i)).filter(l=>(l.filteredCount||0)>0):(a.anchors||[]).map(l=>this.makeSuggestedAnchorNode(l,i)).filter(l=>(l.filteredCount||0)>0)}if(e.kind==="suggested-subtopic"&&e.subtopic)return(e.subtopic.anchors||[]).map(a=>this.makeSuggestedAnchorNode(a,i)).filter(a=>(a.filteredCount||0)>0);if(e.kind==="suggested-anchor"&&e.anchor){let a=e.anchor.suggestions.filter(l=>this.matchesSuggestionFilter(l,i));return se(a,n).map((l,c)=>this.makeProblemNode(l,c+1,i,o))}return[]}getGroupsForSheet(e){switch(e){case"a2z":return S.a2zGroups;case"sde":return S.sdeGroups;case"planly-mark":return S.planlyMarkGroups;case"pattern-mastery":return S.patternMasteryGroups;default:return[]}}makeFavoritesNode(e){let t=Object.keys(e).length;return new _({kind:"favorites",label:"Favourites \u2605",description:t>0?String(t):"star a problem to add it",collapsibleState:t>0?b.TreeItemCollapsibleState.Expanded:b.TreeItemCollapsibleState.Collapsed,iconPath:new b.ThemeIcon("star-full",new b.ThemeColor("charts.yellow")),contextValue:"favorites"})}makeSheetNode(e,t,r,n,i){let o=0,a=0;for(let c of r)for(let u of c.questions)this.matchesFilter(u,n,i)&&(o++,n[u.id]==="solved"&&a++);let l={a2z:"mortar-board",sde:"briefcase","planly-mark":"calendar","pattern-mastery":"layers"};return new _({kind:"sheet",sheetType:e,label:t,description:`${a}/${o}`,collapsibleState:b.TreeItemCollapsibleState.Collapsed,iconPath:new b.ThemeIcon(l[e]||"folder"),contextValue:"sheet"})}makeGroupNode(e,t,r){let n=e.questions.filter(o=>this.matchesFilter(o,t,r)),i=n.filter(o=>t[o.id]==="solved").length;return new _({kind:"group",group:e,filteredCount:n.length,label:`${e.stepNumber}. ${e.groupName}`,description:`${i}/${n.length}`,collapsibleState:b.TreeItemCollapsibleState.Collapsed,iconPath:b.ThemeIcon.Folder,contextValue:"group"})}makeSubtopicNode(e,t,r){let n=e.questions.filter(o=>this.matchesFilter(o,t,r)),i=n.filter(o=>t[o.id]==="solved").length;return new _({kind:"subtopic",subtopic:e,filteredCount:n.length,label:`${e.subtopicNumber}. ${e.subtopicName}`,description:`${i}/${n.length}`,collapsibleState:b.TreeItemCollapsibleState.Collapsed,iconPath:new b.ThemeIcon("list-tree"),contextValue:"subtopic"})}makeDifficultyBucketNode(e,t,r){let n=e.filter(o=>o.difficulty===t),i=n.filter(o=>r[o.id]==="solved").length;return new _({kind:"difficulty-bucket",difficultyBucket:t,problems:n,label:t,description:`${i}/${n.length}`,collapsibleState:b.TreeItemCollapsibleState.Collapsed,iconPath:b.ThemeIcon.Folder,contextValue:"difficulty-bucket",resourceUri:b.Uri.from({scheme:"tuf",authority:"group",path:`/bucket/${t}`,query:`difficulty=${t}`})})}makeSuggestedSheetNode(e,t,r){let n=0;for(let i of t)for(let o of i.anchors||[])for(let a of o.suggestions)this.matchesSuggestionFilter(a,r)&&n++;return new _({kind:"suggested-sheet",label:e,description:`${n} unsolved LC+GfG`,collapsibleState:b.TreeItemCollapsibleState.Collapsed,iconPath:new b.ThemeIcon("sparkle"),contextValue:"sheet"})}makeSuggestedStepNode(e,t){let r=0;for(let n of e.anchors||[])for(let i of n.suggestions)this.matchesSuggestionFilter(i,t)&&r++;return new _({kind:"suggested-group",group:e,filteredCount:r,label:`${e.stepNumber}. ${e.groupName}`,description:`${r} unsolved`,collapsibleState:b.TreeItemCollapsibleState.Collapsed,iconPath:b.ThemeIcon.Folder,contextValue:"group"})}makeSuggestedSubtopicNode(e,t){let r=0;for(let n of e.anchors||[])for(let i of n.suggestions)this.matchesSuggestionFilter(i,t)&&r++;return new _({kind:"suggested-subtopic",subtopic:e,filteredCount:r,label:`${e.subtopicNumber}. ${e.subtopicName}`,description:`${r} unsolved`,collapsibleState:b.TreeItemCollapsibleState.Collapsed,iconPath:new b.ThemeIcon("list-tree"),contextValue:"subtopic"})}makeSuggestedAnchorNode(e,t){let r=e.suggestions.filter(o=>this.matchesSuggestionFilter(o,t)),n=r.filter(o=>!!o.leetcodeUrl).length,i=r.filter(o=>!!o.gfgUrl).length;return new _({kind:"suggested-anchor",anchor:e,filteredCount:r.length,label:`${e.orderIndex}. ${e.title}`,description:`${r.length} (${n} LC | ${i} GfG)`,collapsibleState:b.TreeItemCollapsibleState.Collapsed,iconPath:new b.ThemeIcon("lightbulb"),contextValue:"suggestedAnchor"})}makeProblemNode(e,t,r,n,i=!1){let o=r[e.id]||"unsolved",a=!!n[e.id],l=[];e.sheetType==="pattern-mastery"&&(e.topic&&l.push(e.topic),e.patternTags?.length&&l.push(e.patternTags.slice(0,2).join(", "))),e.leetcodeId?l.push(`LC #${e.leetcodeId}`):e.leetcodeUrl&&l.push("LC"),e.gfgUrl&&l.push("GfG"),e.codeforcesUrl&&l.push(`CF ${e.contestId||""}${e.problemIndex||""}`.trim()),e.duration&&e.sheetType==="a2z-suggested"&&l.push(e.duration);let c=this.getStatusIcon(o,e.itemType),u=new b.MarkdownString(`**${e.title}**

- **Difficulty:** ${e.difficulty} | **Type:** ${e.itemType}
`+(e.leetcodeId?`- **LeetCode:** #${e.leetcodeId} (${ce(e,"leetcode")})
`:"")+(e.gfgUrl?`- **GfG:** ${ce(e,"gfg")}
`:"")+(e.topicTags?.length?`- **Topics:** ${e.topicTags.join(", ")}
`:"")+(e.patternTags?.length?`- **Patterns:** ${e.patternTags.join(", ")}
`:"")+`- **Status:** ${o}${a?" \u2605":""}`);return new _({kind:"problem",problem:e,label:`${a&&!i?"\u2605 ":""}${t}. ${e.title}`,description:l.join(" \xB7 "),tooltip:u,collapsibleState:b.TreeItemCollapsibleState.None,iconPath:c,contextValue:a?"problem-favorite":"problem",command:{title:"Preview Problem",command:"tuf.previewProblem",arguments:[e]},resourceUri:b.Uri.from({scheme:"tuf",authority:"problems",path:`/${e.sheetType}/${e.id}`,query:`difficulty=${e.difficulty}&status=${o}`})})}getStatusIcon(e,t){return this.context?e==="solved"?this.context.asAbsolutePath(Le.join("resources","check.png")):e==="attempted"?this.context.asAbsolutePath(Le.join("resources","x.png")):t==="theory"?new b.ThemeIcon("book"):t==="contest"?new b.ThemeIcon("trophy"):this.context.asAbsolutePath(Le.join("resources","blank.png")):new b.ThemeIcon(e==="solved"?"pass-filled":"code")}},ct=class{_onDidChange=new b.EventEmitter;onDidChangeFileDecorations=this._onDidChange.event;badgeMap={Easy:"EZ",Medium:"MD",Hard:"HD"};colorMap={Easy:new b.ThemeColor("tuf.easy"),Medium:new b.ThemeColor("tuf.medium"),Hard:new b.ThemeColor("tuf.hard")};refresh(){this._onDidChange.fire(void 0)}provideFileDecoration(e){if(e.scheme!=="tuf")return;let r=new URLSearchParams(e.query).get("difficulty")||"",n=this.badgeMap[r];return n?b.workspace.getConfiguration("tuf").get("colorizeProblems",!0)?{badge:n,color:this.colorMap[r],tooltip:`Difficulty: ${r}`}:{badge:n}:void 0}},E=new at,V=new ct;var je=k(require("fs")),Ss=k(require("path")),xs=k(require("vscode")),le=ws(),D={cpp:{key:"cpp",label:"C++",extension:"cpp",skipCompile:!1,defaultCommand:"g++",defaultArgs:"-std=gnu++17 -O2",commentPrefix:"//",blockComment:["/*","*/"]},c:{key:"c",label:"C",extension:"c",skipCompile:!1,defaultCommand:"gcc",defaultArgs:"-O2",commentPrefix:"//",blockComment:["/*","*/"]},python:{key:"python",label:"Python",extension:"py",skipCompile:!0,defaultCommand:"python3",defaultArgs:"",commentPrefix:"#"},java:{key:"java",label:"Java",extension:"java",skipCompile:!1,defaultCommand:"javac",defaultArgs:"",commentPrefix:"//",blockComment:["/*","*/"]},javascript:{key:"javascript",label:"JavaScript (Node.js)",extension:"js",skipCompile:!0,defaultCommand:"node",defaultArgs:"",commentPrefix:"//",blockComment:["/*","*/"]},rust:{key:"rust",label:"Rust",extension:"rs",skipCompile:!1,defaultCommand:"rustc",defaultArgs:"-O",commentPrefix:"//",blockComment:["/*","*/"]},go:{key:"go",label:"Go",extension:"go",skipCompile:!1,defaultCommand:"go",defaultArgs:"",commentPrefix:"//",blockComment:["/*","*/"]},ruby:{key:"ruby",label:"Ruby",extension:"rb",skipCompile:!0,defaultCommand:"ruby",defaultArgs:"",commentPrefix:"#"},csharp:{key:"csharp",label:"C#",extension:"cs",skipCompile:!1,defaultCommand:"dotnet",defaultArgs:"",commentPrefix:"//",blockComment:["/*","*/"]}};function ue(s){let e=Ss.extname(s||"").toLowerCase().replace(/^\./,"");if(e==="cc"||e==="cxx")return"cpp";for(let t of Object.values(D))if(t.extension===e)return t.key;return null}function be(s){return ue(s)!==null}function ti(s){let e=s.replace(/[^a-zA-Z0-9]+/g," ").trim().split(/\s+/).map(t=>t?t[0].toUpperCase()+t.slice(1):"").join("");return e?/^[0-9]/.test(e)?`Prob${e}`:e:"Solution"}function mt(s,e,t,r){if(["cpp","java","python","javascript","c"].includes(r))return le.buildSolutionPath(s,e,t,r);let n=le.buildSolutionPath(s,e,t,"cpp"),i=D[r];return n.replace(/\.cpp$/i,`.${i.extension}`)}function si(s,e){switch(s){case"rust":return`use std::io::{self, Read};

fn main() {
    let mut input = String::new();
    io::stdin().read_to_string(&mut input).unwrap();
}
`;case"go":return`package main

import (
	"bufio"
	"os"
)

func main() {
	in := bufio.NewReader(os.Stdin)
	_ = in
}
`;case"ruby":return`input = $stdin.read
`;case"csharp":return`using System;
using System.Collections.Generic;
using System.Linq;

public class Solution {
    public static void Main(string[] args) {
    }
}
`;default:return le.generateTemplate({id:e,title:e,url:""},null,s)}}function ri(s,e,t){let r=D[s],n=String(t?.statementText||"").replace(/\r\n/g,`
`).trim(),i=[`Problem: ${e.title}`,`Difficulty: ${e.difficulty}`,e.leetcodeUrl?`LeetCode: ${e.leetcodeUrl}`:"",e.gfgUrl?`GfG: ${e.gfgUrl}`:"",e.tufUrl?`TUF: ${e.tufUrl}`:"","",...n.split(`
`).slice(0,50)].filter((o,a)=>a<2||o!==""||n.length>0);if(r.blockComment){let[o,a]=r.blockComment;return`${o}
${i.map(l=>` * ${l.replace(/\*\//g,"* /")}`).join(`
`)}
 ${a}

`}return i.map(o=>`${r.commentPrefix} ${o}`).join(`
`)+`

`}function Cs(s,e,t,r={}){let n=ti(e.id),i="";if(r.templatePath&&r.templatePath.trim()){let o=r.templatePath.trim();je.existsSync(o)?i=je.readFileSync(o,"utf8").replace(/CLASS_NAME/g,n).replace(/PROBLEM_NAME/g,e.title).replace(/PROBLEM_URL/g,e.leetcodeUrl||e.gfgUrl||e.tufUrl||e.url||""):xs.window.showWarningMessage(`Custom template file not found: ${o}`)}return i||(["cpp","java","python","javascript","c"].includes(s)?i=le.generateTemplate(e,t,s):i=si(s,n)),r.includeComment?ri(s,e,t)+i:i}function Ts(s,e){return le.extractSubmissionCode(s,e)}function $s(s,e){return le.isWholeProgram(s,e)}var yr=k(require("fs")),oe=k(require("path")),A=k(require("vscode"));var ks=k(require("crypto")),B=k(require("fs")),W=k(require("path")),Ps=k(require("vscode"));function ni(s){let e=Ps.workspace.getConfiguration("tuf").get("general.saveLocation","").trim();return e?(B.mkdirSync(e,{recursive:!0}),e):W.join(W.dirname(s),".tuf-judge")}function Is(s){let e=W.resolve(s),t=ks.createHash("md5").update(e).digest("hex").slice(0,12);return`.${W.basename(s)}_${t}.prob`}function gt(s){return W.join(ni(s),Is(s))}function ht(s){let e=gt(s);if(B.existsSync(e))try{return JSON.parse(B.readFileSync(e,"utf8"))}catch{return null}let t=W.join(W.dirname(s),".cph",Is(s));if(B.existsSync(t))try{return JSON.parse(B.readFileSync(t,"utf8"))}catch{return null}return null}function Oe(s,e){let t=gt(s);B.mkdirSync(W.dirname(t),{recursive:!0}),B.writeFileSync(t,JSON.stringify(e,null,2),"utf8")}function Es(s){let e=gt(s);if(B.existsSync(e))try{B.unlinkSync(e)}catch{}}var mr=require("child_process"),X=k(require("fs")),gr=k(require("os")),j=k(require("path")),Je=k(require("vscode"));var{runSamples:mo,normalizeOutput:Tt}=bt(),{runLeetCodeSamples:go}=ir(),{lcFormat:Te,lcCasesView:ho,lcDefaultCases:vo,lcSanitizeCases:ya,lcCaseToSample:bo,lcArgsToRaw:yo}=lr(),{gfgDefaultCases:wo,gfgSanitizeCases:wa,gfgCaseToSample:So,GFG_CASE_HINTS:pr}=fr(),{argsToStdin:xo}=Ae(),Ce=new Set;function hr(){for(let s of Ce)try{s.kill("SIGKILL")}catch{try{s.kill()}catch{}}Ce.clear()}function Co(){let s=Je.workspace.getConfiguration("tuf"),e={...s.get("compilerPaths",{})||{}};for(let t of Object.keys(D)){let r=s.get(`language.${t}.Command`,"").trim();r&&!e[t]&&(e[t]=r)}return e}function $t(s){return s&&s.platform==="gfg"&&s.detailVersion||void 0}function Ve(s){let e=[];if($t(s))e=wo(s);else if(Te(s))e=vo(s);else{let r=Array.isArray(s?.samples)?s.samples:[];e=r.length?r.map(n=>({mode:"raw",args:[],raw:String(n?.input||""),expected:String(n?.output||""),custom:!1})):[{mode:"raw",args:[],raw:"",expected:"",custom:!0}]}let t=Date.now();return e.map((r,n)=>({id:t+n,mode:r.mode==="args"?"args":"raw",args:Array.isArray(r.args)?r.args.map(String):[],raw:String(r.raw??""),expected:String(r.expected??""),display:r.display?String(r.display):"",custom:!!r.custom}))}function vr(s){if(Te(s)){let e=ho(s);return{argLabels:e.labels||null,argHint:e.hints?.args,rawHint:e.hints?.raw}}return $t(s)?{argLabels:s.inputFormat?s.inputFormat.labels:null,argHint:pr.args,rawHint:pr.raw}:{argLabels:null,rawHint:"Standard input (stdin)"}}function br(s,e){let t=e.map(r=>String(r??""));return Te(s)?yo(t):xo(t,s?.inputFormat)}function To(s,e){return $t(s)?So(s,e):Te(s)?bo(e):{input:e.raw,output:e.expected}}function xe(s,e,t,r,n){return new Promise(i=>{let o=Date.now(),a="",l="",c=!1,u=!1,d;try{d=(0,mr.spawn)(s,e,{cwd:t,windowsHide:!0,stdio:["pipe","pipe","pipe"]})}catch(p){i({stdout:"",stderr:p?.message||String(p),code:-1,time:0,timeOut:!1,err:p?.message});return}Ce.add(d);let f=setTimeout(()=>{c=!0;try{d.kill("SIGKILL")}catch{}},n);d.stdout?.on("data",p=>a+=p.toString("utf8")),d.stderr?.on("data",p=>l+=p.toString("utf8")),d.on("error",p=>{u||(u=!0,clearTimeout(f),Ce.delete(d),i({stdout:a,stderr:l||p.message,code:-1,time:Date.now()-o,timeOut:c,err:p.message}))}),d.on("close",p=>{u||(u=!0,clearTimeout(f),Ce.delete(d),i({stdout:a,stderr:l,code:p,time:Date.now()-o,timeOut:c}))});try{d.stdin?.write(r)}catch{}try{d.stdin?.end()}catch{}})}async function $o(s,e,t,r){let n=Je.workspace.getConfiguration("tuf"),i=D[e],o=(n.get(`language.${e}.Command`,i.defaultCommand)||i.defaultCommand).trim(),a=(n.get(`language.${e}.Args`,i.defaultArgs)||"").split(/\s+/).filter(Boolean),l=X.mkdtempSync(j.join(gr.tmpdir(),"tuf-extra-")),c=process.platform==="win32",u=j.join(l,c?"sol.exe":"sol.bin"),d=o,f=[];try{if(e==="ruby")d=o,f=[s,...a];else if(e==="rust"){let m=await xe(o,[s,"-o",u,...a],j.dirname(s),"",25e3);if(m.code!==0)return{compiled:!1,compileError:m.stderr||m.stdout||"Rust compile failed",results:[]};d=u}else if(e==="go"){let m=await xe(o,["build","-o",u,s,...a],j.dirname(s),"",25e3);if(m.code!==0)return{compiled:!1,compileError:m.stderr||m.stdout||"Go build failed",results:[]};d=u}else if(e==="csharp")if(o.includes("dotnet")){let m=j.join(l,"tuf_run.csproj");X.writeFileSync(m,'<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net8.0</TargetFramework></PropertyGroup></Project>',"utf8"),X.copyFileSync(s,j.join(l,"Program.cs"));let v=j.join(l,"out"),g=await xe(o,["build",m,"-c","Release","-o",v,...a],l,"",3e4);if(g.code!==0)return{compiled:!1,compileError:g.stderr||g.stdout||"dotnet build failed",results:[]};d=j.join(v,c?"tuf_run.exe":"tuf_run")}else{let m=j.join(l,"sol.exe"),v=await xe(o,[s,`-out:${m}`,...a],j.dirname(s),"",25e3);if(v.code!==0)return{compiled:!1,compileError:v.stderr||v.stdout||"C# compile failed",results:[]};d=c?m:"mono",f=c?[]:[m]}let p=[];for(let m of t){let v=await xe(d,f,j.dirname(s),m.raw,r),g="AC",C=!0;v.timeOut?(g="TLE",C=!1):v.code!==0?(g="RE",C=!1):Tt(m.expected)!==""&&Tt(v.stdout)!==Tt(m.expected)&&(g="WA",C=!1),p.push({id:m.id,verdict:g,pass:C,stdout:v.stdout,expected:m.expected,stderr:v.stderr,time:v.time,timeOut:v.timeOut})}return{compiled:!0,results:p}}finally{try{X.rmSync(l,{recursive:!0,force:!0})}catch{}}}async function kt(s,e,t,r={}){let n=ue(s);if(!n)return{compiled:!1,compileError:`Unsupported file extension: ${j.basename(s)}`,results:[]};let i=r.timeoutMs??Math.max(250,Number(Je.workspace.getConfiguration("tuf").get("general.timeOut",3e3))||3e3);if(["rust","go","ruby","csharp"].includes(n))return $o(s,n,e,i);let o=e.map(f=>To(t,f)),l=Te(t)?go:mo,c=Co(),u=await l(s,n,o,c,t||{});return u.compiled?{compiled:!0,results:(u.results||[]).map((f,p)=>{let m=e[p],v="AC";return f.skipped?v="RE":f.timedOut?v="TLE":f.exitCode!==0&&!f.passed?v="RE":f.passed||(v="WA"),{id:m.id,verdict:v,pass:!!f.passed,skipped:!!f.skipped,stdout:String(f.actual??""),expected:String(f.expected??""),stderr:String(f.stderr??""),time:Number(f.durationMs??0),timeOut:!!f.timedOut}})}:{compiled:!1,compileError:u.compileError||"Compilation failed",results:[]}}var $e=class{static viewType="tuf.judgeView";view;currentMeta=null;currentDetails=null;currentProblem=null;currentResults=new Map;runningCaseIds=new Set;compiling=!1;compileError;onShowDescription;onSubmitRequested;onCreateLocalRequested;onAllPassed;configureCallbacks(e){this.onShowDescription=e.onShowDescription,this.onSubmitRequested=e.onSubmitRequested,this.onCreateLocalRequested=e.onCreateLocalRequested,this.onAllPassed=e.onAllPassed}resolveWebviewView(e){this.view=e,e.webview.options={enableScripts:!0,localResourceRoots:[y.getExtensionUri()]},e.webview.html=this.buildShellHtml(e.webview),e.webview.onDidReceiveMessage(async t=>{if(!(!t||typeof t!="object"))switch(t.command){case"ready":{this.postState();break}case"runAll":{await this.runAll();break}case"runSingle":{await this.runSingle(Number(t.id));break}case"stop":{hr(),this.runningCaseIds.clear(),this.compiling=!1,this.postState();break}case"addCase":{if(!this.currentMeta)return;let r=Date.now()+Math.floor(Math.random()*1e3),n=!!(this.currentMeta.argLabels&&this.currentMeta.argLabels.length>0);this.currentMeta.cases.push({id:r,mode:n?"args":"raw",args:n?this.currentMeta.argLabels.map(()=>""):[],raw:"",expected:"",custom:!0}),this.persistCurrentMeta(),this.postState();break}case"deleteCase":{if(!this.currentMeta)return;let r=Number(t.id);this.currentMeta.cases=this.currentMeta.cases.filter(n=>n.id!==r),this.currentResults.delete(r),this.persistCurrentMeta(),this.postState();break}case"updateCase":{if(!this.currentMeta)return;let r=Number(t.id),n=this.currentMeta.cases.find(i=>i.id===r);n&&(Array.isArray(t.args)&&(n.args=t.args.map(String)),typeof t.raw=="string"&&(n.raw=t.raw),typeof t.expected=="string"&&(n.expected=t.expected),(t.mode==="raw"||t.mode==="args")&&(n.mode=t.mode),this.persistCurrentMeta());break}case"toRaw":{if(!this.currentMeta)return;let r=Number(t.id),n=this.currentMeta.cases.find(i=>i.id===r);n&&(n.raw=br(this.currentDetails,n.args||[]),n.mode="raw",this.persistCurrentMeta(),this.postState());break}case"resetCases":{if(!this.currentMeta)return;this.currentMeta.cases=Ve(this.currentDetails),this.currentResults.clear(),this.compileError=void 0,this.persistCurrentMeta(),this.postState();break}case"clearCases":{if(!this.currentMeta)return;Es(this.currentMeta.srcPath),this.currentMeta.local||await y.saveCases(this.currentMeta.problemId,null),this.currentMeta=null,this.currentResults.clear(),this.compileError=void 0,this.postState();break}case"showDescription":{this.currentMeta&&this.onShowDescription&&await this.onShowDescription(this.currentMeta);break}case"submit":{this.currentMeta&&this.onSubmitRequested&&await this.onSubmitRequested(this.currentMeta);break}case"createLocal":{this.onCreateLocalRequested&&await this.onCreateLocalRequested();break}case"openUrl":{typeof t.url=="string"&&t.url.startsWith("http")&&A.env.openExternal(A.Uri.parse(t.url));break}}}),this.postState()}async focus(e=!0){this.view?this.view.show?.(e):await A.commands.executeCommand("tuf.judgeView.focus")}setProblemContext(e,t,r,n=!1){if(this.currentProblem=e,this.currentDetails=t,this.currentResults.clear(),this.runningCaseIds.clear(),this.compiling=!1,this.compileError=void 0,!r)return this.currentMeta=null,this.postState(),null;let i=vr(t),o=ht(r)?.cases;(!o||o.length===0)&&(o=Ve(t));let a={problemId:e?.id||oe.parse(r).name,title:e?.title||oe.basename(r),sheetType:e?.sheetType,platform:t?.platform||"local",url:e?.leetcodeUrl||e?.gfgUrl||e?.tufUrl||e?.url||r,srcPath:r,timeLimit:Math.max(250,Number(A.workspace.getConfiguration("tuf").get("general.timeOut",3e3))||3e3),argLabels:i.argLabels,argHint:i.argHint,rawHint:i.rawHint,cases:o,local:!e};return this.currentMeta=a,Oe(r,a),n&&this.focus(!0),this.postState(),a}getCurrentMeta(){return this.currentMeta}getCurrentProblem(){return this.currentProblem}getCurrentDetails(){return this.currentDetails}async syncFromActiveEditor(e=A.window.activeTextEditor){if(!e||e.document.uri.scheme!=="file")return this.currentMeta;let t=e.document.uri.fsPath;if(!be(t))return this.currentMeta=null,this.currentProblem=null,this.currentDetails=null,this.currentResults.clear(),this.compileError=void 0,this.postState(),null;let r=y.getFileProblemId(t),n=(r?S.findProblemById(r):null)||S.findProblemByFilePath(t);if(n){let o=y.getProblem(n.id);return this.setProblemContext(n,o,t,!1)}let i=ht(t);return i?(this.currentMeta=i,this.currentProblem=null,this.currentDetails=null,this.currentResults.clear(),this.compileError=void 0,this.postState(),i):(this.currentMeta=null,this.currentProblem=null,this.currentDetails=null,this.currentResults.clear(),this.compileError=void 0,this.postState(),null)}async ensureLocalMetaForEditor(e=A.window.activeTextEditor){if(!e||e.document.uri.scheme!=="file")return A.window.showInformationMessage("Open a solution file first."),null;let t=e.document.uri.fsPath;if(!be(t))return A.window.showErrorMessage(`Unsupported file extension: ${oe.basename(t)}`),null;let r=await this.syncFromActiveEditor(e);if(r)return r;let n={problemId:oe.parse(t).name,title:`Local: ${oe.basename(t)}`,platform:"local",url:t,srcPath:t,timeLimit:Math.max(250,Number(A.workspace.getConfiguration("tuf").get("general.timeOut",3e3))||3e3),argLabels:null,rawHint:"Standard input (stdin)",cases:[{id:Date.now(),mode:"raw",args:[],raw:"",expected:"",custom:!0}],local:!0};return this.currentMeta=n,Oe(t,n),await this.focus(!0),this.postState(),n}async runAll(e){let t=e||this.currentMeta||await this.ensureLocalMetaForEditor();if(!t)return;if(!yr.existsSync(t.srcPath)){A.window.showErrorMessage(`Source file not found: ${t.srcPath}`);return}t.cases.length===0&&(t.cases=Ve(this.currentDetails),this.persistCurrentMeta());let r=await A.workspace.openTextDocument(t.srcPath);r.isDirty&&await r.save(),this.currentMeta=t,this.compileError=void 0,this.currentResults.clear(),this.compiling=!0,this.runningCaseIds=new Set(t.cases.map(a=>a.id)),await this.focus(!0),this.postState();let n=await kt(t.srcPath,t.cases,this.currentDetails,{timeoutMs:t.timeLimit});if(this.compiling=!1,this.runningCaseIds.clear(),!n.compiled){this.compileError=n.compileError||"Compilation failed",this.postState();return}for(let a of n.results)this.currentResults.set(a.id,a);this.postState(),n.results.filter(a=>String(a.expected||"").trim()!=="").length>0&&n.results.every(a=>a.pass&&!a.skipped)&&this.onAllPassed&&await this.onAllPassed(t)}async runSingle(e){let t=this.currentMeta;if(!t)return;let r=t.cases.find(o=>o.id===e);if(!r)return;let n=await A.workspace.openTextDocument(t.srcPath);n.isDirty&&await n.save(),this.compileError=void 0,this.compiling=!0,this.runningCaseIds.add(r.id),this.postState();let i=await kt(t.srcPath,[r],this.currentDetails,{timeoutMs:t.timeLimit});this.compiling=!1,this.runningCaseIds.delete(r.id),i.compiled?i.results[0]&&this.currentResults.set(r.id,i.results[0]):this.compileError=i.compileError||"Compilation failed",this.postState()}persistCurrentMeta(){this.currentMeta&&(Oe(this.currentMeta.srcPath,this.currentMeta),this.currentMeta.local||y.saveCases(this.currentMeta.problemId,this.currentMeta.cases))}computeSummary(){if(this.compileError)return{verdict:"CE",text:"Compilation Error (CE)"};if(!this.currentMeta||this.currentMeta.cases.length===0)return{verdict:"",text:""};let e=this.currentMeta.cases.map(i=>this.currentResults.get(i.id)).filter(i=>!!i);if(e.length===0)return{verdict:"",text:""};let t=e.filter(i=>i.pass).length,r=this.currentMeta.cases.length,n=Math.max(...e.map(i=>i.time||0));return e.some(i=>i.verdict==="TLE")?{verdict:"TLE",text:`TLE \u2022 ${t}/${r} Passed \u2022 max ${n}ms`}:e.some(i=>i.verdict==="RE")?{verdict:"RE",text:`RE \u2022 ${t}/${r} Passed \u2022 max ${n}ms`}:e.some(i=>i.verdict==="WA")?{verdict:"WA",text:`WA \u2022 ${t}/${r} Passed \u2022 max ${n}ms`}:t===r&&e.length===r?{verdict:"AC",text:`AC \u2022 ${t}/${r} Passed \u2022 max ${n}ms`}:{verdict:"",text:`${t}/${r} Passed`}}postState(){this.view&&this.view.webview.postMessage({command:"state",state:{meta:this.currentMeta,results:Object.fromEntries(this.currentResults.entries()),runningIds:Array.from(this.runningCaseIds),compiling:this.compiling,compileError:this.compileError,summary:this.computeSummary()}})}buildShellHtml(e){let t=e.asWebviewUri(A.Uri.joinPath(y.getExtensionUri(),"public","styles","judge.css")),r=e.asWebviewUri(A.Uri.joinPath(y.getExtensionUri(),"public","styles","codicon.css"));return`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${e.cspSource} 'unsafe-inline'; font-src ${e.cspSource}; script-src 'unsafe-inline';" />
  <link rel="stylesheet" href="${t}" />
  <link rel="stylesheet" href="${r}" />
</head>
<body>
  <div id="root"></div>
  <script>
    const vscode = acquireVsCodeApi();
    let appState = null;
    const expandedOverrides = new Map();

    function escapeHtml(s) {
      return String(s ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    function showToast(msg) {
      const existing = document.getElementById('tuf-toast');
      if (existing) existing.remove();
      const el = document.createElement('div');
      el.id = 'tuf-toast';
      el.className = 'toast';
      el.textContent = msg;
      document.body.appendChild(el);
      setTimeout(() => el.remove(), 1400);
    }

    function isMinimized(id, res, isRun) {
      if (expandedOverrides.has(id)) return expandedOverrides.get(id);
      if (isRun) return true;
      if (res && res.pass) return true;
      return false;
    }

    function render() {
      const root = document.getElementById('root');
      if (!appState || !appState.meta) {
        root.innerHTML = \`
          <div class="fallback">
            <h3>TUF Striver Judge</h3>
            <p>Select a problem from TUF Striver Explorer or open a solution file (.cpp, .c, .py, .java, .js, .rs, .go, .rb, .cs).</p>
            <div class="row" style="justify-content:center;">
              <button class="btn btn-accent" onclick="vscode.postMessage({command:'createLocal'})">
                <i class="codicon codicon-add"></i> Attach Judge to Active File
              </button>
            </div>
          </div>
        \`;
        return;
      }

      const { meta, results, runningIds, compiling, compileError, summary } = appState;
      const runningSet = new Set(runningIds || []);
      const argLabels = meta.argLabels || [];

      const cardsHtml = (meta.cases || []).map((tc, idx) => {
        const res = results[tc.id];
        const isRun = runningSet.has(tc.id);
        const min = isMinimized(tc.id, res, isRun);
        const verdictClass = isRun ? 'running' : (res ? 'verdict-' + res.verdict : '');
        const pillHtml = isRun
          ? '<span class="verdict-pill RUNNING">Running</span>'
          : res
          ? \`<span class="verdict-pill \${res.verdict}">\${res.verdict}</span><span class="exec-time">\${res.timeOut ? 'TLE' : (res.time ?? 0) + 'ms'}</span>\`
          : '';

        const inputHtml = tc.mode === 'args' && argLabels.length > 0
          ? \`
            <div class="io-block">
              <div class="io-label-row">
                <span>Arguments</span>
                <div class="io-mini-actions">
                  <span class="mini-chip" onclick="toRaw(\${tc.id})">To Raw</span>
                </div>
              </div>
              \${argLabels.map((lbl, aIdx) => \`
                <div class="arg-row">
                  <span class="arg-name">\${escapeHtml(lbl)}</span>
                  <input id="arg-\${tc.id}-\${aIdx}" class="arg-input" value="\${escapeHtml((tc.args || [])[aIdx] || '')}" oninput="updateArgs(\${tc.id}, \${argLabels.length})" />
                </div>
              \`).join('')}
            </div>
          \`
          : \`
            <div class="io-block">
              <div class="io-label-row">
                <span>Input (stdin)</span>
                <div class="io-mini-actions">
                  <span class="mini-chip" onclick="copyText('raw-\${tc.id}')">Copy</span>
                </div>
              </div>
              <textarea id="raw-\${tc.id}" class="io-textarea" oninput="updateRaw(\${tc.id})">\${escapeHtml(tc.raw)}</textarea>
            </div>
          \`;

        return \`
          <div class="case \${verdictClass} \${min ? 'minimized' : ''}" data-id="\${tc.id}">
            <div class="case-header">
              <div class="case-toggle" onclick="toggleCase(\${tc.id})">
                <i class="codicon codicon-\${min ? 'chevron-down' : 'chevron-up'}"></i>
                <span class="case-num">TC \${idx + 1}</span>
                \${pillHtml}
              </div>
              <div class="case-actions">
                <button class="btn btn-green btn-sm" title="Run Single" onclick="runSingle(\${tc.id})" \${isRun ? 'disabled' : ''}>
                  <i class="codicon codicon-play"></i>
                </button>
                <button class="btn btn-red btn-sm" title="Delete" onclick="deleteCase(\${tc.id})">
                  <i class="codicon codicon-trash"></i>
                </button>
              </div>
            </div>
            <div class="case-body">
              \${inputHtml}
              <div class="io-block">
                <div class="io-label-row">
                  <span>Expected Output</span>
                  <div class="io-mini-actions">
                    <span class="mini-chip" onclick="copyText('exp-\${tc.id}')">Copy</span>
                  </div>
                </div>
                <textarea id="exp-\${tc.id}" class="io-textarea" oninput="updateExpected(\${tc.id})">\${escapeHtml(tc.expected)}</textarea>
              </div>
              \${res ? \`
                <div class="io-block">
                  <div class="io-label-row">
                    <span>Actual Output</span>
                    <div class="io-mini-actions">
                      <span class="mini-chip" onclick="setAsExpected(\${tc.id})">Set Expected</span>
                      <span class="mini-chip" onclick="copyText('act-\${tc.id}')">Copy</span>
                    </div>
                  </div>
                  <textarea id="act-\${tc.id}" class="io-textarea" readonly>\${escapeHtml(res.stdout)}</textarea>
                </div>
                \${res.stderr ? \`
                  <div class="io-block">
                    <div class="io-label-row"><span>Notes / Stderr</span></div>
                    <textarea class="io-textarea" readonly>\${escapeHtml(res.stderr)}</textarea>
                  </div>
                \` : ''}
              \` : ''}
            </div>
          </div>
        \`;
      }).join('');

      root.innerHTML = \`
        <div class="meta">
          <div class="meta-top">
            <h2 class="problem-title" title="\${escapeHtml(meta.title)}">
              \${meta.url && meta.url.startsWith('http')
                ? \`<a href="#" onclick="vscode.postMessage({command:'openUrl',url:'\${escapeHtml(meta.url)}'})">\${escapeHtml(meta.title)}</a>\`
                : escapeHtml(meta.title)}
            </h2>
            \${compiling ? '<span class="loader" title="Compiling..."></span>' : ''}
          </div>
          <div class="meta-sub">
            <span>\${escapeHtml(meta.platform || 'local')}</span>
            <span>&bull;</span>
            <span>\${meta.cases.length} case(s)</span>
            \${!meta.local ? \`<button class="btn btn-sm" onclick="vscode.postMessage({command:'resetCases'})" title="Reset to statement examples">Reset Samples</button>\` : ''}
          </div>
          \${summary && summary.text ? \`
            <div class="summary-banner \${summary.verdict}">
              <span>\${escapeHtml(summary.text)}</span>
            </div>
          \` : ''}
        </div>

        \${compileError ? \`
          <div class="compile-error-box">
            <div class="compile-error-title">Compilation Error (CE)</div>
            <pre class="compile-error-pre">\${escapeHtml(compileError)}</pre>
          </div>
        \` : ''}

        <div class="results">\${cardsHtml}</div>

        <div class="actions">
          <div class="row">
            <button class="btn btn-blue" onclick="vscode.postMessage({command:'runAll'})" title="Run All (Ctrl+Alt+B)">
              <i class="codicon codicon-run-all"></i> Run All
            </button>
            <button class="btn btn-green" onclick="vscode.postMessage({command:'addCase'})" title="Add Custom Testcase">
              <i class="codicon codicon-add"></i> New
            </button>
            \${!meta.local ? \`
              <button class="btn btn-accent right" onclick="vscode.postMessage({command:'submit'})" title="Smart Submit (Ctrl+Alt+S)">
                <i class="codicon codicon-cloud-upload"></i> Submit
              </button>
            \` : ''}
          </div>
          <div class="row">
            <button class="btn btn-orange" onclick="vscode.postMessage({command:'stop'})">
              <i class="codicon codicon-debug-stop"></i> Stop
            </button>
            \${!meta.local ? \`
              <button class="btn" onclick="vscode.postMessage({command:'showDescription'})">
                <i class="codicon codicon-book"></i> Statement
              </button>
            \` : ''}
            <button class="btn btn-red right" onclick="vscode.postMessage({command:'clearCases'})">
              <i class="codicon codicon-trash"></i> Clear
            </button>
          </div>
        </div>
      \`;
    }

    function toggleCase(id) {
      const res = appState?.results?.[id];
      const isRun = (appState?.runningIds || []).includes(id);
      expandedOverrides.set(id, !isMinimized(id, res, isRun));
      render();
    }
    function runSingle(id) {
      expandedOverrides.delete(id);
      vscode.postMessage({ command: 'runSingle', id });
    }
    function deleteCase(id) {
      vscode.postMessage({ command: 'deleteCase', id });
    }
    function toRaw(id) {
      vscode.postMessage({ command: 'toRaw', id });
    }
    function updateArgs(id, count) {
      const args = [];
      for (let i = 0; i < count; i++) {
        args.push(document.getElementById('arg-' + id + '-' + i)?.value ?? '');
      }
      const tc = appState?.meta?.cases?.find(c => c.id === id);
      if (tc) tc.args = args;
      vscode.postMessage({ command: 'updateCase', id, args, mode: 'args' });
    }
    function updateRaw(id) {
      const raw = document.getElementById('raw-' + id)?.value ?? '';
      const tc = appState?.meta?.cases?.find(c => c.id === id);
      if (tc) tc.raw = raw;
      vscode.postMessage({ command: 'updateCase', id, raw, mode: 'raw' });
    }
    function updateExpected(id) {
      const expected = document.getElementById('exp-' + id)?.value ?? '';
      const tc = appState?.meta?.cases?.find(c => c.id === id);
      if (tc) tc.expected = expected;
      vscode.postMessage({ command: 'updateCase', id, expected });
    }
    function setAsExpected(id) {
      const act = document.getElementById('act-' + id)?.value ?? '';
      const expEl = document.getElementById('exp-' + id);
      if (expEl) {
        expEl.value = act;
        updateExpected(id);
        showToast('Updated Expected Output');
      }
    }
    function copyText(elId) {
      const el = document.getElementById(elId);
      if (!el) return;
      navigator.clipboard?.writeText(el.value || '');
      showToast('Copied to clipboard');
    }

    window.addEventListener('message', (event) => {
      if (event.data?.command === 'state') {
        appState = event.data.state;
        render();
      }
    });

    vscode.postMessage({ command: 'ready' });
  </script>
</body>
</html>`}},q=new $e;var N=k(require("vscode"));var Pt=class{panel;currentProblem=null;currentDetails=null;sideMode=!1;show(e,t,r=!1){this.currentProblem=e,this.currentDetails=t,this.sideMode=r;let n=r?`Statement: ${e.title}`:`${e.title} \u2014 TUF Striver`,i=r?N.ViewColumn.Two:N.ViewColumn.One,o=r;this.panel?(this.panel.title=n,this.panel.reveal(i,o)):(this.panel=N.window.createWebviewPanel("tuf.preview",n,{viewColumn:i,preserveFocus:o},{enableScripts:!0,retainContextWhenHidden:!0,localResourceRoots:[y.getExtensionUri()]}),this.panel.onDidDispose(()=>{this.panel=void 0}),this.panel.webview.onDidReceiveMessage(async a=>{if(!(!a||typeof a!="object"||!this.currentProblem))switch(a.command){case"codeNow":await N.commands.executeCommand("tuf.showProblem",this.currentProblem);break;case"toggleFavorite":await N.commands.executeCommand("tuf.toggleFavorite",this.currentProblem),this.refreshContent();break;case"toggleSolved":await N.commands.executeCommand("tuf.toggleSolved",this.currentProblem),this.refreshContent();break;case"matchPlatform":await N.commands.executeCommand("tuf.matchPlatform",this.currentProblem);break;case"refreshStatement":await N.commands.executeCommand("tuf.previewProblem",this.currentProblem,!0);break;case"openUrl":typeof a.url=="string"&&a.url.startsWith("http")&&N.env.openExternal(N.Uri.parse(a.url));break}})),this.refreshContent()}refreshContent(){!this.panel||!this.currentProblem||(this.panel.webview.html=this.renderHtml(this.panel.webview,this.currentProblem,this.currentDetails))}renderHtml(e,t,r){let n=e.asWebviewUri(N.Uri.joinPath(y.getExtensionUri(),"public","styles","katex.min.css")),i=e.asWebviewUri(N.Uri.joinPath(y.getExtensionUri(),"public","scripts","katex.min.js")),o=e.asWebviewUri(N.Uri.joinPath(y.getExtensionUri(),"public","scripts","auto-render.min.js")),a=y.getStatus(t.id),l=y.isFavorite(t.id),c=t.difficulty==="Easy"?"#22c55e":t.difficulty==="Medium"?"#f59e0b":"#ef4444",u=[];t.leetcodeUrl&&u.push({label:t.leetcodeId?`LeetCode #${t.leetcodeId}`:"LeetCode",url:t.leetcodeUrl}),t.gfgUrl&&u.push({label:"GeeksforGeeks",url:t.gfgUrl}),t.codeforcesUrl&&u.push({label:"Codeforces",url:t.codeforcesUrl}),t.tufUrl&&u.push({label:"takeUforward",url:t.tufUrl}),t.blogUrl&&u.push({label:"Editorial",url:t.blogUrl}),t.youtubeUrl&&u.push({label:"YouTube",url:t.youtubeUrl});let d=Array.from(new Set([...t.topicTags||[],...t.patternTags||[]])),f=r?.statementHtml||`<p>${this.escapeHtml(r?.statementText||"Statement could not be fetched offline. Click Code Now to create your solution file or open on platform.")}</p>`,p=Array.isArray(r?.samples)?r.samples:[],m=p.length>0?`
        <section class="samples">
          <h2>Examples</h2>
          ${p.map((g,C)=>`
              <div class="sample-card">
                <div class="sample-grid">
                  <div>
                    <div class="sample-hdr"><span>Input ${C+1}</span><button class="copy-btn" onclick="copyPre('in-${C}')">Copy</button></div>
                    <pre id="in-${C}">${this.escapeHtml(g.display||g.input||"")}</pre>
                  </div>
                  <div>
                    <div class="sample-hdr"><span>Output ${C+1}</span><button class="copy-btn" onclick="copyPre('out-${C}')">Copy</button></div>
                    <pre id="out-${C}">${this.escapeHtml(g.output||"")}</pre>
                  </div>
                </div>
              </div>`).join("")}
        </section>`:"",v=t.leetcodeUrl||t.gfgUrl||t.tufUrl||t.url||"";return`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${e.cspSource} https: data:; style-src ${e.cspSource} 'unsafe-inline'; font-src ${e.cspSource} data:; script-src ${e.cspSource} 'unsafe-inline';" />
  <link rel="stylesheet" href="${n}" />
  <script src="${i}"></script>
  <script src="${o}"></script>
  <style>
    :root {
      --bg: var(--vscode-editor-background, #14171c);
      --fg: var(--vscode-editor-foreground, #e5e7eb);
      --muted: var(--vscode-descriptionForeground, #9ca3af);
      --card: rgba(255, 255, 255, 0.04);
      --border: rgba(255, 255, 255, 0.1);
      --accent: #f97316;
    }
    body.vscode-light {
      --bg: var(--vscode-editor-background, #ffffff);
      --fg: var(--vscode-editor-foreground, #1e293b);
      --muted: var(--vscode-descriptionForeground, #475569);
      --card: rgba(15, 23, 42, 0.03);
      --border: rgba(15, 23, 42, 0.12);
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: var(--bg);
      color: var(--fg);
      max-width: 920px;
      margin: 0 auto;
      padding: 22px 22px 96px 22px;
      line-height: 1.62;
    }
    .header-card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 16px 18px;
      margin-bottom: 18px;
    }
    .title-row {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      flex-wrap: wrap;
    }
    h1.title { margin: 0; font-size: 1.48rem; }
    h1.title a { color: var(--fg); text-decoration: none; }
    h1.title a:hover { color: var(--accent); }
    .actions { display: flex; gap: 7px; flex-wrap: wrap; }
    .btn {
      padding: 5px 11px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--card);
      color: var(--fg);
      cursor: pointer;
      font-size: 0.8rem;
      font-weight: 600;
    }
    .btn:hover { border-color: var(--accent); color: var(--accent); }
    .badges, .links-row, .tags-row {
      display: flex;
      flex-wrap: wrap;
      gap: 7px;
      margin-top: 10px;
    }
    .badge {
      font-size: 0.76rem;
      font-weight: 700;
      padding: 2px 9px;
      border-radius: 999px;
      border: 1px solid var(--border);
    }
    .tag {
      font-size: 0.74rem;
      padding: 2px 8px;
      border-radius: 6px;
      background: rgba(249, 115, 22, 0.14);
      color: var(--accent);
    }
    .statement pre, .sample-card pre {
      background: rgba(0, 0, 0, 0.25);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 10px 12px;
      overflow-x: auto;
      font-family: Consolas, monospace;
      font-size: 0.86rem;
    }
    body.vscode-light .statement pre, body.vscode-light .sample-card pre {
      background: #f1f5f9;
    }
    .statement code {
      font-family: Consolas, monospace;
      background: rgba(128, 128, 128, 0.16);
      padding: 1px 4px;
      border-radius: 4px;
    }
    .statement pre code { background: transparent; padding: 0; }
    .sample-card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 12px;
      margin-bottom: 10px;
    }
    .sample-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    @media (max-width: 640px) { .sample-grid { grid-template-columns: 1fr; } }
    .sample-hdr { display: flex; justify-content: space-between; font-size: 0.78rem; color: var(--muted); font-weight: 700; margin-bottom: 4px; }
    .copy-btn {
      font-size: 0.72rem;
      padding: 2px 7px;
      border-radius: 5px;
      border: 1px solid var(--border);
      background: var(--card);
      color: var(--fg);
      cursor: pointer;
    }
    #code-now {
      position: fixed;
      bottom: 24px;
      right: 24px;
      background: #f97316;
      color: #fff;
      border: none;
      border-radius: 12px;
      padding: 13px 24px;
      font-size: 0.95rem;
      font-weight: 800;
      cursor: pointer;
      box-shadow: 0 10px 28px rgba(249, 115, 22, 0.35);
    }
    #code-now:hover { transform: translateY(-2px); }
  </style>
</head>
<body>
  <div class="header-card">
    <div class="title-row">
      <h1 class="title">
        ${v?`<a href="#" onclick="vscode.postMessage({command:'openUrl',url:'${this.escapeHtml(v)}'})">${this.escapeHtml(t.title)}</a>`:this.escapeHtml(t.title)}
      </h1>
      <div class="actions">
        <button class="btn" onclick="vscode.postMessage({command:'toggleFavorite'})">${l?"\u2605 Favourited":"\u2606 Favourite"}</button>
        <button class="btn" onclick="vscode.postMessage({command:'toggleSolved'})">${a==="solved"?"\u2705 Solved":"Mark Solved"}</button>
        <button class="btn" onclick="vscode.postMessage({command:'matchPlatform'})">Link LC/GfG/CF</button>
        <button class="btn" onclick="vscode.postMessage({command:'refreshStatement'})">\u21BB Refresh</button>
      </div>
    </div>
    <div class="badges">
      <span class="badge" style="color:${c}; border-color:${c}55;">${this.escapeHtml(t.difficulty)}</span>
      <span class="badge">${this.escapeHtml(t.groupName)}</span>
      ${t.subtopicName?`<span class="badge">${this.escapeHtml(t.subtopicName)}</span>`:""}
      ${t.duration?`<span class="badge">${this.escapeHtml(t.duration)}</span>`:""}
    </div>
    ${u.length?`<div class="links-row">${u.map(g=>`<button class="btn" onclick="vscode.postMessage({command:'openUrl',url:'${this.escapeHtml(g.url)}'})">${this.escapeHtml(g.label)} \u2197</button>`).join("")}</div>`:""}
    ${d.length?`<div class="tags-row">${d.map(g=>`<span class="tag">${this.escapeHtml(g)}</span>`).join("")}</div>`:""}
  </div>

  <div class="statement">${f}</div>
  ${m}

  ${this.sideMode?"":`<button id="code-now" onclick="vscode.postMessage({command:'codeNow'})">Code Now</button>`}

  <script>
    const vscode = acquireVsCodeApi();
    function copyPre(id) {
      const el = document.getElementById(id);
      if (el) navigator.clipboard?.writeText(el.textContent || '');
    }
    document.addEventListener('DOMContentLoaded', () => {
      if (window.renderMathInElement) {
        renderMathInElement(document.body, {
          delimiters: [
            { left: '$$', right: '$$', display: true },
            { left: '$', right: '$', display: false }
          ],
          throwOnError: false
        });
      }
    });
  </script>
</body>
</html>`}escapeHtml(e){return String(e??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}},It=new Pt;var{fetchProblemDetails:Lo,searchLeetCodeCandidates:_o,searchGfgCandidates:Ro,searchCodeforcesCandidates:Fo,parseUrlInfo:Do}=rt(),{signInToLeetCode:jo,signOutFromLeetCode:Oo}=Tr(),Ho=Nt(),Bo=["Default","Difficulty (Easy -> Hard)","Difficulty (Hard -> Easy)","Name (A -> Z)"],Go={leetcode:"LeetCode",gfg:"GeeksforGeeks",codeforces:"Codeforces",takeuforward:"takeUforward",cses:"CSES"};function Rr(s,e,t){return new Promise((r,n)=>{let i=JSON.stringify(t),o=Fr.request(s,{method:"POST",headers:{"Content-Type":"application/json","User-Agent":"Mozilla/5.0",...e},timeout:15e3},a=>{let l=[];a.on("data",c=>l.push(c)),a.on("end",()=>{try{r(JSON.parse(Buffer.concat(l).toString("utf8")))}catch(c){n(c)}})});o.on("timeout",()=>o.destroy(new Error(`Request timed out: ${s}`))),o.on("error",n),o.write(i),o.end()})}var Ut=class{context;tracker;onProgressUpdated;initialize(e,t,r){this.context=e,this.tracker=t,this.onProgressUpdated=r}getConfig(){return h.workspace.getConfiguration("tuf")}resolveProblem(e){if(e instanceof _&&e.problem)return e.problem;if(e&&typeof e=="object"&&typeof e.id=="string"&&typeof e.title=="string")return e;if(e instanceof h.Uri&&e.scheme==="file"){let r=y.getFileProblemId(e.fsPath);return r?S.findProblemById(r):S.findProblemByFilePath(e.fsPath)}let t=h.window.activeTextEditor;if(t&&t.document.uri.scheme==="file"){let r=y.getFileProblemId(t.document.uri.fsPath);if(r)return S.findProblemById(r);let n=S.findProblemByFilePath(t.document.uri.fsPath);if(n)return n}return q.getCurrentProblem()}async loadDetails(e,t=!1){return Lo(Yt(e),y.asFetcherCacheStore(),t)}async previewProblem(e,t=!1,r=!1){let n=this.resolveProblem(e);if(!n){h.window.showInformationMessage("Select a TUF Striver problem or open a Striver solution file first.");return}let i=await h.window.withProgress({location:h.ProgressLocation.Notification,title:`Loading ${n.title}...`,cancellable:!1},()=>this.loadDetails(n,t));It.show(n,i,r)}async pickLanguage(){let e=this.getConfig(),t=e.get("general.defaultLanguage","cpp");if(t&&t!=="none"&&t in D)return t;let r=e.get("general.menuChoices","cpp python java javascript c rust go ruby csharp").split(/\s+/).filter(o=>o in D),n=Array.from(new Set([...r,...Object.keys(D)])),i=await h.window.showQuickPick(n.map(o=>({label:D[o].label,description:`.${D[o].extension}`,key:o})),{placeHolder:"Select language for this TUF Striver solution"});return i?i.key:null}async showProblem(e,t=!1){let r=this.resolveProblem(e);if(!r){h.window.showInformationMessage("Select a TUF Striver problem first.");return}let n=h.workspace.workspaceFolders?.[0]?.uri.fsPath;if(!n){h.window.showInformationMessage("Open a workspace folder first.");return}let i=await this.pickLanguage();if(!i)return;let o=await h.window.withProgress({location:h.ProgressLocation.Notification,title:`Preparing ${r.title}...`,cancellable:!1},()=>this.loadDetails(r,t)),a=this.getConfig(),l=a.get("general.workspaceFolder","Striver"),c=mt(n,l,r,i),u=a.get("showDescription","In Webview"),d=u==="In File Comment"||u==="Both",f=a.get("general.defaultLanguageTemplateFileLocation","");if(!R.existsSync(c)){R.mkdirSync(O.dirname(c),{recursive:!0});let v=Cs(i,r,o,{templatePath:f,includeComment:d});R.writeFileSync(c,v,"utf8")}await y.setFileProblemMapping(c,r.id);let p=await h.workspace.openTextDocument(c);await h.window.showTextDocument(p,h.ViewColumn.One);let m=a.get("general.autoShowJudge",!0);q.setProblemContext(r,o,c,m),this.tracker.setActiveProblem({id:r.id,title:r.title}),(u==="In Webview"||u==="Both")&&It.show(r,o,!0)}async testSolution(e){if(e instanceof h.Uri&&e.scheme==="file"){let n=await h.workspace.openTextDocument(e);await h.window.showTextDocument(n,h.ViewColumn.One)}let t=h.window.activeTextEditor;if(!t||t.document.uri.scheme!=="file"||!be(t.document.uri.fsPath)){h.window.showInformationMessage("Open a supported solution file first.");return}let r=await q.ensureLocalMetaForEditor(t);r&&await q.runAll(r)}async openWithCode(e,t,r,n=!1){let i=r;!i&&h.window.activeTextEditor?.document.uri.scheme==="file"&&(i=h.window.activeTextEditor.document.uri.fsPath);let o=null,a;if(i&&R.existsSync(i)){let l=h.workspace.textDocuments.find(f=>f.uri.scheme==="file"&&O.resolve(f.uri.fsPath)===O.resolve(i));l?.isDirty&&await l.save();let c=l?l.getText():R.readFileSync(i,"utf8");a=ue(i)||"cpp";let u=e?y.getProblem(e.id):null;o=n||$s(u,a)?c:Ts(c,a),o.trim()||(o=c)}await Ho.openOnSite(h,this.context,{url:t,code:o,language:a,siteName:Go[Do(t).platform]||"the problem page",configSection:"tuf",commandPrefix:"tuf",label:"TUF"})}async submitSolution(e){let t=null,r;e&&typeof e=="object"&&typeof e.srcPath=="string"?(t=e,r=t.srcPath):e instanceof h.Uri&&e.scheme==="file"&&(r=e.fsPath);let n=this.resolveProblem(e);if(!n){t?.url?.startsWith("http")?await this.openWithCode(null,t.url,r,!0):h.window.showInformationMessage("No TUF Striver problem associated with the active file.");return}await this.quickOpenPlatform(n,r)}async submitToLeetCode(e){let t=this.resolveProblem(e);t&&(!t.leetcodeUrl&&!(await this.matchPlatform(t,"leetcode"))?.leetcodeUrl||await this.openWithCode(t,t.leetcodeUrl))}async submitToTuf(e){let t=this.resolveProblem(e);if(!t)return;let r=t.tufUrl||(t.url.includes("takeuforward.org")?t.url:t.blogUrl);if(!r){h.window.showWarningMessage(`No takeUforward link available for "${t.title}".`);return}await this.openWithCode(t,r)}async submitToGfg(e){let t=this.resolveProblem(e);t&&(!t.gfgUrl&&!(await this.matchPlatform(t,"gfg"))?.gfgUrl||await this.openWithCode(t,t.gfgUrl))}async submitToCodeforces(e){let t=this.resolveProblem(e);if(!t||!t.codeforcesUrl&&!(await this.matchPlatform(t,"codeforces"))?.codeforcesUrl)return;let r=t.contestId?`https://codeforces.com/contest/${t.contestId}/submit`:t.codeforcesUrl;await this.openWithCode(t,r,void 0,!0)}async quickOpenPlatform(e,t){let r=this.resolveProblem(e);if(!r)return;let n=[];if(r.leetcodeUrl&&n.push({label:"LeetCode",description:r.leetcodeUrl,run:()=>this.openWithCode(r,r.leetcodeUrl,t)}),r.gfgUrl&&n.push({label:"GeeksforGeeks",description:r.gfgUrl,run:()=>this.openWithCode(r,r.gfgUrl,t)}),r.tufUrl||r.blogUrl){let o=r.tufUrl||r.blogUrl;n.push({label:"takeUforward",description:o,run:()=>this.openWithCode(r,o,t)})}if(r.codeforcesUrl){let o=r.contestId?`https://codeforces.com/contest/${r.contestId}/submit`:r.codeforcesUrl;n.push({label:"Codeforces",description:o,run:()=>this.openWithCode(r,o,t,!0)})}if(r.csesUrl&&n.push({label:"CSES",description:r.csesUrl,run:()=>this.openWithCode(r,r.csesUrl,t,!0)}),n.length===0){h.window.showWarningMessage(`No platform link available for "${r.title}".`);return}if(n.length===1){await n[0].run();return}let i=await h.window.showQuickPick(n,{placeHolder:`Submit / Open "${r.title}" on:`});i&&await i.run()}async matchPlatform(e,t=""){let r=this.resolveProblem(e);if(!r)return null;let n=t;if(!n){let c=await h.window.showQuickPick([{label:"$(code) LeetCode",value:"leetcode"},{label:"$(symbol-method) GeeksforGeeks",value:"gfg"},{label:"$(flame) Codeforces",value:"codeforces"}],{placeHolder:`Match "${r.title}" on:`});if(!c)return null;n=c.value}let i=await h.window.showInputBox({prompt:`Search ${n.toUpperCase()} for "${r.title}"`,value:r.title});if(!i)return null;let o=null;if(n==="leetcode"){let c=await _o(i,15),u=await h.window.showQuickPick(c.map(f=>({label:`#${f.frontendQuestionId}. ${f.title}`,description:`${f.difficulty} \xB7 ${f.titleSlug}`,c:f})),{placeHolder:"Select LeetCode match"});if(!u)return null;let d=u.c;o={leetcodeUrl:`https://leetcode.com/problems/${d.titleSlug}/`,leetcodeSlug:d.titleSlug,leetcodeId:d.frontendQuestionId,leetcodeQuestionId:d.questionId,topicTags:d.topicTags}}else if(n==="gfg"){let c=await Ro(i,15),u=await h.window.showQuickPick(c.map(f=>({label:f.title,description:`${f.difficulty} \xB7 ${f.slug}`,c:f})),{placeHolder:"Select GeeksforGeeks match"});if(!u)return null;let d=u.c;o={gfgUrl:d.url,gfgSlug:d.slug,topicTags:d.topicTags}}else if(n==="codeforces"){let c=await Fo(i,15),u=await h.window.showQuickPick(c.map(f=>({label:`${f.contestId}${f.index}. ${f.title}`,description:f.rating?`Rating ${f.rating}`:"",c:f})),{placeHolder:"Select Codeforces match"});if(!u)return null;let d=u.c;o={codeforcesUrl:d.url,contestId:d.contestId,problemIndex:d.index,rating:d.rating,topicTags:d.tags}}if(!o)return null;let l={...y.getCustomMatch(r.id)||{},...o};return await y.setCustomMatch(r.id,l),S.applyCustomMatch(r.id,l),Object.assign(r,l),E.refresh(),await this.previewProblem(r,!0),l}async searchProblem(){let e=y.getAllStatuses(),t=y.getAllFavorites(),r=S.getAllProblems(),n=r.map(o=>{let a=e[o.id]==="solved"?"$(check) ":"",l=t[o.id]?"\u2605 ":"";return{label:`${a}${l}${o.title}`,description:`${o.sheetType.toUpperCase()} \xB7 ${o.difficulty}${o.leetcodeId?` \xB7 LC #${o.leetcodeId}`:""}`,detail:`${o.groupName}${o.subtopicName?` > ${o.subtopicName}`:""}`,problem:o}}),i=await h.window.showQuickPick(n,{matchOnDescription:!0,matchOnDetail:!0,placeHolder:`Search across ${r.length} TUF Striver problems...`});i&&await this.previewProblem(i.problem)}async pickOne(){let e=y.getAllStatuses(),t=S.getPrimaryProblems(),r=await h.window.showQuickPick([{label:"$(sparkle) Random Unsolved Problem",mode:"unsolved"},{label:"$(symbol-misc) Random Problem (Any)",mode:"any"},{label:"$(layers) Pick by Difficulty",mode:"diff"},{label:"$(tag) Pick by Topic / Pattern",mode:"tag"}],{placeHolder:"Pick One \u2014 Choose selection mode"});if(!r)return;let n=t;if(r.mode==="unsolved"){let i=t.filter(o=>e[o.id]!=="solved");n=i.length?i:t}else if(r.mode==="diff"){let i=await h.window.showQuickPick(["Easy","Medium","Hard"],{placeHolder:"Select difficulty"});if(!i)return;let o=t.filter(a=>a.difficulty===i&&e[a.id]!=="solved");n=o.length?o:t.filter(a=>a.difficulty===i)}else if(r.mode==="tag"){let i=S.getAvailableTags(),o=await h.window.showQuickPick(i.map(l=>({label:l.tag,description:`${l.count}`})),{placeHolder:"Select tag"});if(!o)return;let a=t.filter(l=>[...l.topicTags||[],...l.patternTags||[]].includes(o.label));n=a.length?a:t}n.length&&await this.previewProblem(n[Math.floor(Math.random()*n.length)])}async filterByDifficulty(){let e=await h.window.showQuickPick(["All","Easy","Medium","Hard"],{placeHolder:`Current difficulty filter: ${E.difficultyFilter}`});e&&E.setDifficultyFilter(e)}async filterByTag(){let e=S.getAvailableTags(),t=await h.window.showQuickPick([{label:"All",description:"Clear tag filter"},...e.map(r=>({label:r.tag,description:`${r.count}`}))],{placeHolder:`Current tag filter: ${E.tagFilter}`});t&&E.setTagFilter(t.label)}async sortProblems(){let e=this.getConfig().get("problems.sortStrategy","Default"),t=await h.window.showQuickPick(Bo.map(r=>({label:`${r===e?"$(check) ":"    "}${r}`,s:r})),{placeHolder:"Select problem sort strategy"});!t||t.s===e||(await this.getConfig().update("problems.sortStrategy",t.s,h.ConfigurationTarget.Global),E.refresh())}async toggleHideSolved(){let e=this.getConfig().get("hideSolved",!1);await this.getConfig().update("hideSolved",!e,h.ConfigurationTarget.Global),E.refresh()}async switchDefaultLanguage(){let e=this.getConfig().get("general.defaultLanguage","cpp"),t=[{label:`${e==="none"?"$(check) ":"    "}Prompt every time (none)`,value:"none"},...Object.keys(D).map(n=>({label:`${e===n?"$(check) ":"    "}${D[n].label} (.${D[n].extension})`,value:n}))],r=await h.window.showQuickPick(t,{placeHolder:"Select default programming language"});r&&(await this.getConfig().update("general.defaultLanguage",r.value,h.ConfigurationTarget.Global),h.window.showInformationMessage(`TUF Striver default language set to: ${r.value}`))}async setFavorite(e,t){let r=this.resolveProblem(e);r&&(await y.setFavorite(r,t),E.refresh())}async toggleFavorite(e){let t=this.resolveProblem(e);t&&(await y.setFavorite(t,!y.isFavorite(t.id)),E.refresh())}async toggleSolved(e){let t=this.resolveProblem(e);if(!t)return;let r=y.getStatus(t.id)==="solved"?"unsolved":"solved";await y.setStatus(t.id,r),r==="solved"?this.tracker.markSolved(t.id,t.title):this.tracker.markUnsolved(t.id),E.refresh(),V.refresh(),this.onProgressUpdated?.()}async organizeFolder(){let e=h.workspace.workspaceFolders?.[0]?.uri.fsPath;if(!e)return;let t=this.getConfig().get("general.workspaceFolder","Striver"),r=O.join(e,t);if(!R.existsSync(r))return;let n=0;for(let i of R.readdirSync(r,{withFileTypes:!0})){if(!i.isFile())continue;let o=O.join(r,i.name),a=O.basename(i.name,O.extname(i.name)).toLowerCase(),l=S.findProblemById(a);if(!l)continue;let c=ue(o)||"cpp",u=mt(e,t,l,c);O.resolve(u)===O.resolve(o)||R.existsSync(u)||(R.mkdirSync(O.dirname(u),{recursive:!0}),R.renameSync(o,u),n++)}h.window.showInformationMessage(`Organized ${n} matching file(s) inside "${t}".`)}async syncLeetCodeProfile(){let e=this.getConfig(),t=e.get("leetcodeUsername","sky_13"),r=await h.window.showInputBox({prompt:"Enter public LeetCode username",value:t||"sky_13"});if(!r?.trim())return;let n=r.trim();n!==t&&await e.update("leetcodeUsername",n,h.ConfigurationTarget.Global);let i=new Set,o=await Rr("https://leetcode.com/graphql",{Referer:"https://leetcode.com/"},{query:"query($u:String!,$limit:Int!){ recentAcSubmissionList(username:$u,limit:$limit){ titleSlug } }",variables:{u:n,limit:100}});for(let l of o?.data?.recentAcSubmissionList||[])l?.titleSlug&&i.add(String(l.titleSlug).toLowerCase());let a=0;for(let l of S.getAllProblems()){let c=String(l.leetcodeSlug||"").toLowerCase();c&&i.has(c)&&y.getStatus(l.id)!=="solved"&&(await y.setStatus(l.id,"solved"),a++)}E.refresh(),V.refresh(),this.onProgressUpdated?.(),h.window.showInformationMessage(`Synced ${i.size} recent LeetCode AC(s) for "${n}". Marked ${a} new solved.`)}async syncGfgProfile(){let e=this.getConfig(),t=e.get("gfgUsername",""),r=await h.window.showInputBox({prompt:"Enter GeeksforGeeks handle",value:t});if(!r?.trim())return;let n=r.trim();n!==t&&await e.update("gfgUsername",n,h.ConfigurationTarget.Global);let i=await Rr("https://practiceapi.geeksforgeeks.org/api/v1/user/problems/submissions/",{},{handle:n,requestType:"",year:"",month:""});if(i?.status!=="success"){h.window.showErrorMessage(`Could not load GfG submissions for "${n}".`);return}let o=new Set;for(let l of Object.values(i.result||{}))if(!(!l||typeof l!="object"))for(let c of Object.values(l))c?.slug&&o.add(String(c.slug).trim().toLowerCase());let a=0;for(let l of S.getAllProblems()){let c=String(l.gfgSlug||"").toLowerCase();c&&o.has(c)&&y.getStatus(l.id)!=="solved"&&(await y.setStatus(l.id,"solved"),a++)}E.refresh(),V.refresh(),this.onProgressUpdated?.(),h.window.showInformationMessage(`Synced ${o.size} GfG solved problem(s) for "${n}". Marked ${a} new solved.`)}async leetcodeSignIn(){await jo(y.getSecrets())}async leetcodeSignOut(){await Oo(y.getSecrets())}async clearCache(){await y.clearProblemCache(),h.window.showInformationMessage("TUF Striver problem cache cleared.")}},$=new Ut;var x=k(require("vscode")),zo=5e3,Wo=15e3,qo=50;function fe(s){let e=Math.max(0,Math.floor(Number(s)||0)),t=Math.floor(e/3600),r=Math.floor(e%3600/60),n=e%60,i=String(r).padStart(2,"0"),o=String(n).padStart(2,"0");return t>0?`${t}:${i}:${o}`:`${i}:${o}`}function Lt(s){let e=Math.max(0,Math.round(Number(s)||0)),t=Math.floor(e/3600),r=Math.floor(e%3600/60),n=e%60;return t>0?`${t}h ${r}m`:r>0?`${r}m ${String(n).padStart(2,"0")}s`:`${n}s`}function Jo(s,e,t=10){let r=Math.max(1,e),n=Math.min(t,Math.max(1,r)),i=Math.max(0,Math.min(n,Math.floor(s/r*n+1e-9)));return"\u25B0".repeat(i)+"\u25B1".repeat(n-i)}function Vo(s){let e=Math.max(1,s.target),t=Math.max(1,s.durationSec),r=s.solved>=e,n=s.elapsedSec>=t,i=e*Math.min(1,Math.max(0,s.elapsedSec)/t),o=i-s.solved,a=Math.max(0,t-s.elapsedSec),l=Math.max(0,e-s.solved),c=l>0?a/l:0,u;return r?u="green":n?u="red":o<1?u="green":o<2?u="orange":u="red",{level:u,done:r,timeUp:n,expected:i,deficit:o,remainingSec:a,remainingProblems:l,neededSecPerProblem:c}}var Qe=class{context;configSection;commandPrefix;label;shortPrefix;startButtonText;now;keys;times;session;active=null;paused=!1;autoPaused=!1;lastTickAt;lastActivityAt;lastPersistAt;dirty=!1;changedIds=new Set;disposables=[];sessionItem;timerItem;constructor(e,t){this.context=e,this.configSection=t.configSection,this.commandPrefix=t.commandPrefix,this.label=t.label,this.shortPrefix=t.shortPrefix??"TUF ",this.startButtonText=t.startButtonText??"$(target) TUF Session",this.now=t.now??(()=>Date.now()),this.keys={times:`${t.commandPrefix}.practice.times`,session:`${t.commandPrefix}.practice.session`,history:`${t.commandPrefix}.practice.sessionHistory`},this.times={...e.globalState.get(this.keys.times)??{}},this.session=e.globalState.get(this.keys.session)??null,this.lastTickAt=this.now(),this.lastActivityAt=this.now(),this.lastPersistAt=this.now();let r=t.priority??46;this.sessionItem=x.window.createStatusBarItem(x.StatusBarAlignment.Left,r+1),this.sessionItem.command=`${this.commandPrefix}.sessionMenu`,this.timerItem=x.window.createStatusBarItem(x.StatusBarAlignment.Left,r),this.timerItem.command=`${this.commandPrefix}.timerMenu`,this.disposables.push(this.sessionItem,this.timerItem);let n=()=>this.noteActivity();if(this.disposables.push(x.workspace.onDidChangeTextDocument(n),x.window.onDidChangeTextEditorSelection(n),x.window.onDidChangeActiveTextEditor(n),x.window.onDidChangeWindowState(i=>{i?.focused&&n()}),x.commands.registerCommand(`${this.commandPrefix}.startSession`,()=>this.promptStartSession()),x.commands.registerCommand(`${this.commandPrefix}.endSession`,()=>this.endSession("ended")),x.commands.registerCommand(`${this.commandPrefix}.sessionMenu`,()=>this.showSessionMenu()),x.commands.registerCommand(`${this.commandPrefix}.timerMenu`,()=>this.showTimerMenu()),x.commands.registerCommand(`${this.commandPrefix}.toggleTimer`,()=>this.togglePause()),x.commands.registerCommand(`${this.commandPrefix}.resetTimer`,()=>this.resetActiveTimer())),t.autoTick!==!1){let i=setInterval(()=>this.tick(),1e3);this.disposables.push({dispose:()=>clearInterval(i)})}e.subscriptions.push(this),this.render()}config(e,t){return x.workspace.getConfiguration(this.configSection).get(e,t)}get timerEnabled(){return this.config("timer.enabled",!0)!==!1}setActiveProblem(e){this.tick();let t=e?.id?{id:String(e.id),title:String(e.title||e.id)}:null;if(this.active?.id===t?.id){t&&this.active&&(this.active.title=t.title);return}if(this.active=t,this.paused=!1,this.autoPaused=!1,this.lastActivityAt=this.now(),t){let r=this.times[t.id]||{seconds:0};r.title=t.title,this.times[t.id]=r,this.touch(t.id)}this.render()}touch(e){this.changedIds.add(e),this.dirty=!0}getSeconds(e){let t=this.times[String(e)];return t?Math.floor(t.seconds||0):0}isRunning(){return!!this.active&&this.timerEnabled&&!this.paused&&!this.autoPaused}isAutoPaused(){return this.autoPaused}noteActivity(){this.lastActivityAt=this.now(),this.autoPaused&&(this.autoPaused=!1,this.lastTickAt=this.now(),this.render())}togglePause(){this.active&&(this.tick(),this.autoPaused?(this.autoPaused=!1,this.paused=!1):this.paused=!this.paused,this.lastActivityAt=this.now(),this.lastTickAt=this.now(),this.render())}resetActiveTimer(){if(!this.active)return;let e=this.times[this.active.id]||{seconds:0,title:this.active.title};e.seconds=0,delete e.solvedSeconds,this.times[this.active.id]=e,this.touch(this.active.id),this.lastTickAt=this.now(),this.persist(),this.render()}tick(){let e=this.now(),t=e-this.lastTickAt;if(this.lastTickAt=e,this.active&&this.timerEnabled&&!this.paused&&!this.autoPaused&&t>0){let r=Math.max(1,Number(this.config("timer.idleMinutes",5))||5)*6e4;if(e-this.lastActivityAt>r)this.autoPaused=!0;else{let n=this.times[this.active.id]||{seconds:0,title:this.active.title};n.seconds=(n.seconds||0)+Math.min(t,zo)/1e3,this.times[this.active.id]=n,this.touch(this.active.id)}}this.checkSessionEvents(e),this.dirty&&e-this.lastPersistAt>=Wo&&this.persist(),this.render()}markSolved(e,t){let r=String(e);this.tick();let n=this.times[r]||{seconds:0};t&&(n.title=String(t)),n.solvedSeconds===void 0&&(n.solvedSeconds=Math.floor(n.seconds||0),n.solvedAt=this.now()),this.times[r]=n;let i=!1;this.session&&!this.session.solved.some(o=>o.id===r)&&(this.session.solved.push({id:r,title:n.title||r,at:this.now(),seconds:Math.floor(n.seconds||0)}),i=!0),this.touch(r),this.persist(i),this.checkSessionEvents(this.now()),this.render()}markUnsolved(e){let t=String(e),r=this.times[t];r&&(delete r.solvedSeconds,delete r.solvedAt),this.session&&(this.session.solved=this.session.solved.filter(n=>n.id!==t),this.session.solved.length<this.session.target&&(this.session.targetNotified=!1)),this.touch(t),this.persist(!!this.session),this.render()}getSession(){return this.session}sessionPace(e=this.now()){return this.session?Vo({target:this.session.target,solved:this.session.solved.length,elapsedSec:(e-this.session.startedAt)/1e3,durationSec:this.session.durationSec}):null}startSession(e,t){let r=Math.max(60,Math.round(Number(e)*60));return this.session={id:`s${this.now()}`,startedAt:this.now(),durationSec:r,target:Math.max(1,Math.round(Number(t))),solved:[],timeUpNotified:!1,targetNotified:!1},this.persist(!0),this.render(),this.session}async promptStartSession(){if(this.session){if(await x.window.showWarningMessage(`${this.label}: a practice session is already running. End it and start a new one?`,{modal:!0},"End and start new")!=="End and start new")return;await this.endSession("replaced",!0)}let e=o=>/^\d+$/.test(String(o).trim())&&Number(o)>0?void 0:"Enter a whole number greater than 0",t=await x.window.showInputBox({title:`${this.label}: Start Practice Session (1/2)`,prompt:"How long is the session, in minutes?",value:String(this.config("session.defaultMinutes",60)),validateInput:e});if(t===void 0)return;let r=await x.window.showInputBox({title:`${this.label}: Start Practice Session (2/2)`,prompt:"How many problems do you want to solve in that time?",value:String(this.config("session.defaultTarget",10)),validateInput:e});if(r===void 0)return;let n=this.startSession(Number(t),Number(r)),i=Lt(n.durationSec/n.target);x.window.showInformationMessage(`${this.label}: session started \u2014 ${n.target} problem(s) in ${Number(t)} min (~${i} each).`)}extendSession(e){if(!this.session)return;let t=Math.round((this.now()-this.session.startedAt)/1e3);this.session.durationSec=Math.max(this.session.durationSec,t)+Math.round(e*60),this.session.timeUpNotified=!1,this.persist(!0),this.render()}async endSession(e="ended",t=!1){if(!this.session)return t||x.window.showInformationMessage(`${this.label}: no practice session is running.`),null;let r=this.session,n=Math.max(0,Math.min((this.now()-r.startedAt)/1e3,r.durationSec)),i={id:r.id,startedAt:r.startedAt,endedAt:this.now(),durationSec:r.durationSec,elapsedSec:Math.round(n),target:r.target,solved:r.solved,reason:e},o=[...this.context.globalState.get(this.keys.history)??[],i].slice(-qo);if(this.session=null,this.persist(!0),await this.context.globalState.update(this.keys.history,o),this.render(),!t){let a=i.solved.length,l=a>0?` Average ${Lt(i.elapsedSec/a)} per problem.`:"";x.window.showInformationMessage(`${this.label}: session over \u2014 ${a}/${i.target} solved in ${Lt(i.elapsedSec)}.${l}`)}return i}checkSessionEvents(e){let t=this.session;if(!t)return;let r=this.sessionPace(e);r&&(r.done&&!t.targetNotified?(t.targetNotified=!0,this.persist(!0),x.window.showInformationMessage(`${this.label}: target hit \u2014 ${t.solved.length}/${t.target} solved with ${fe(r.remainingSec)} left!`,"End session","Keep going").then(n=>{n==="End session"&&this.session?.id===t.id&&this.endSession("target-reached")})):r.timeUp&&!r.done&&!t.timeUpNotified&&(t.timeUpNotified=!0,this.persist(!0),x.window.showWarningMessage(`${this.label}: time is up \u2014 ${t.solved.length}/${t.target} solved.`,"Extend 15 min","End session").then(n=>{!this.session||this.session.id!==t.id||(n==="Extend 15 min"?this.extendSession(15):n==="End session"&&this.endSession("time-up"))})))}async showSessionMenu(){if(!this.session){await this.promptStartSession();return}let e=this.sessionPace(),t=[];this.active&&!this.session.solved.some(n=>n.id===this.active.id)&&t.push({label:`$(check) Mark "${this.active.title}" solved`,action:"markActive"}),t.push({label:"$(debug-stop) End session",action:"end"},{label:"$(add) Extend by 15 minutes",action:"extend"},{label:"$(list-unordered) Show solved in this session",action:"list"},{label:"$(debug-restart) Start a new session",action:"new"});let r=await x.window.showQuickPick(t,{placeHolder:`${this.session.solved.length}/${this.session.target} solved, ${fe(e.remainingSec)} left`});r&&(r.action==="markActive"&&this.active?this.markSolved(this.active.id,this.active.title):r.action==="end"?await this.endSession("ended"):r.action==="extend"?this.extendSession(15):r.action==="new"?await this.promptStartSession():r.action==="list"&&(this.session.solved.length?await x.window.showQuickPick(this.session.solved.map((n,i)=>({label:`${i+1}. ${n.title}`,description:`time on problem ${fe(n.seconds)}`})),{placeHolder:"Solved in this session"}):x.window.showInformationMessage(`${this.label}: nothing solved in this session yet.`)))}async showTimerMenu(){if(!this.active)return;let e=this.isRunning(),t=await x.window.showQuickPick([{label:e?"$(debug-pause) Pause timer":"$(debug-start) Resume timer",action:"toggle"},{label:"$(discard) Reset this problem's timer",action:"reset"},{label:this.session?"$(target) Session options":"$(target) Start a practice session",action:"session"}],{placeHolder:`${this.active.title} \u2014 ${fe(this.getSeconds(this.active.id))}`});t&&(t.action==="toggle"?this.togglePause():t.action==="reset"?this.resetActiveTimer():await this.showSessionMenu())}render(){if(this.active&&this.timerEnabled){let i=this.isRunning(),o=i?"$(watch)":"$(debug-pause)";this.timerItem.text=`${o} ${this.shortPrefix}${fe(this.getSeconds(this.active.id))}`;let a=i?"running":this.autoPaused?"paused (idle)":"paused";this.timerItem.tooltip=`${this.label} timer \u2014 ${this.active.title}
State: ${a}. Click for options.`,this.timerItem.show()}else this.timerItem.hide();if(!this.session){this.config("session.showStartButton",!0)!==!1?(this.sessionItem.text=this.startButtonText,this.sessionItem.tooltip=`${this.label}: start a timed practice session (N problems in M minutes)`,this.sessionItem.color=void 0,this.sessionItem.backgroundColor=void 0,this.sessionItem.show()):this.sessionItem.hide();return}let e=this.session,t=this.sessionPace(),r=e.solved.length,n=t.timeUp?"time up":`${fe(t.remainingSec)} left`;this.sessionItem.text=`$(target) ${this.shortPrefix}${r}/${e.target} ${Jo(r,e.target)} ${n}`,t.level==="green"?(this.sessionItem.color=new x.ThemeColor("charts.green"),this.sessionItem.backgroundColor=void 0):t.level==="orange"?(this.sessionItem.color=void 0,this.sessionItem.backgroundColor=new x.ThemeColor("statusBarItem.warningBackground")):(this.sessionItem.color=void 0,this.sessionItem.backgroundColor=new x.ThemeColor("statusBarItem.errorBackground")),this.sessionItem.tooltip=`${this.label} session: ${r}/${e.target} solved (${n})`,this.sessionItem.show()}persist(e=!1){this.lastPersistAt=this.now(),this.dirty=!1;let t={...this.context.globalState.get(this.keys.times)??{}};for(let r of this.changedIds)this.times[r]?t[r]=this.times[r]:delete t[r];this.changedIds.clear(),this.times=t,this.context.globalState.update(this.keys.times,t),e&&this.context.globalState.update(this.keys.session,this.session)}dispose(){this.tick(),this.persist(!1);for(let e of this.disposables)try{e.dispose()}catch{}this.disposables=[]}};var Qo=Nt();function Ko(s){y.initialize(s),S.initialize(s.extensionPath),E.initialize(s);let e=y.getAllCustomMatches();for(let[a,l]of Object.entries(e))S.applyCustomMatch(a,l);let t=new Qe(s,{configSection:"tuf",commandPrefix:"tuf",label:"TUF",shortPrefix:"TUF ",startButtonText:"$(target) TUF Session",priority:46}),r=w.window.createStatusBarItem(w.StatusBarAlignment.Left,50);r.command="tuf.searchProblem",r.tooltip="Search Striver A2Z, SDE Sheet, Planly & Pattern Mastery problems";let n=()=>{let a=y.getAllStatuses(),l=p=>{let m=0,v=0;for(let g of p)for(let C of g.questions)v++,a[C.id]==="solved"&&m++;return{solved:m,total:v}},c=l(S.a2zGroups),u=l(S.sdeGroups),d=l(S.planlyMarkGroups),f=l(S.patternMasteryGroups);r.text=`$(mortar-board) A2Z: ${c.solved}/${c.total} \xB7 SDE: ${u.solved}/${u.total} \xB7 Planly: ${d.solved}/${d.total} \xB7 Patterns: ${f.solved}/${f.total}`,r.show()};$.initialize(s,t,n),q.configureCallbacks({onShowDescription:async a=>{let l=S.findProblemById(a.problemId);l&&await $.previewProblem(l,!1,!0)},onSubmitRequested:async a=>{await $.submitSolution(a)},onCreateLocalRequested:async()=>{await q.ensureLocalMetaForEditor()},onAllPassed:async a=>{!a.local&&a.problemId&&(w.workspace.getConfiguration("tuf").get("autoMarkSolved",!0)?(await y.setStatus(a.problemId,"solved"),t.markSolved(a.problemId,a.title)):y.getStatus(a.problemId)==="unsolved"&&await y.setStatus(a.problemId,"attempted"),E.refresh(),V.refresh(),n())}});let i=w.window.createTreeView("tufExplorer",{treeDataProvider:E,showCollapseAll:!0}),o=async a=>{await q.syncFromActiveEditor(a);let l=q.getCurrentProblem();l?t.setActiveProblem({id:l.id,title:l.title}):t.setActiveProblem(null)};s.subscriptions.push(i,r,w.window.registerFileDecorationProvider(V),w.window.registerWebviewViewProvider($e.viewType,q,{webviewOptions:{retainContextWhenHidden:w.workspace.getConfiguration("tuf").get("general.retainWebviewContext",!0)}}),w.window.onDidChangeActiveTextEditor(a=>{o(a)}),w.workspace.onDidChangeConfiguration(a=>{(a.affectsConfiguration("tuf.hideSolved")||a.affectsConfiguration("tuf.problems.sortStrategy"))&&E.refresh(),a.affectsConfiguration("tuf.colorizeProblems")&&V.refresh(),(a.affectsConfiguration("tuf.timer")||a.affectsConfiguration("tuf.session"))&&t.render()}),w.commands.registerCommand("tuf.refreshExplorer",()=>{E.refresh(),V.refresh(),n()}),w.commands.registerCommand("tuf.searchProblem",()=>$.searchProblem()),w.commands.registerCommand("tuf.pickOne",()=>$.pickOne()),w.commands.registerCommand("tuf.sortProblems",()=>$.sortProblems()),w.commands.registerCommand("tuf.toggleHideSolved",()=>$.toggleHideSolved()),w.commands.registerCommand("tuf.filterByDifficulty",()=>$.filterByDifficulty()),w.commands.registerCommand("tuf.filterByTag",()=>$.filterByTag()),w.commands.registerCommand("tuf.clearFilters",()=>E.clearFilters()),w.commands.registerCommand("tuf.previewProblem",(a,l,c)=>$.previewProblem(a,!!l,!!c)),w.commands.registerCommand("tuf.showProblem",a=>$.showProblem(a)),w.commands.registerCommand("tuf.testSolution",a=>$.testSolution(a)),w.commands.registerCommand("tuf.submitSolution",a=>$.submitSolution(a)),w.commands.registerCommand("tuf.submitToLeetCode",a=>$.submitToLeetCode(a)),w.commands.registerCommand("tuf.submitToTuf",a=>$.submitToTuf(a)),w.commands.registerCommand("tuf.submitToGfg",a=>$.submitToGfg(a)),w.commands.registerCommand("tuf.submitToCodeforces",a=>$.submitToCodeforces(a)),w.commands.registerCommand("tuf.quickOpenPlatform",a=>$.quickOpenPlatform(a)),w.commands.registerCommand("tuf.matchPlatform",a=>$.matchPlatform(a)),w.commands.registerCommand("tuf.addFavorite",a=>$.setFavorite(a,!0)),w.commands.registerCommand("tuf.removeFavorite",a=>$.setFavorite(a,!1)),w.commands.registerCommand("tuf.toggleFavorite",a=>$.toggleFavorite(a)),w.commands.registerCommand("tuf.toggleSolved",a=>$.toggleSolved(a)),w.commands.registerCommand("tuf.switchDefaultLanguage",()=>$.switchDefaultLanguage()),w.commands.registerCommand("tuf.organizeFolder",()=>$.organizeFolder()),w.commands.registerCommand("tuf.syncLeetCodeProfile",()=>$.syncLeetCodeProfile()),w.commands.registerCommand("tuf.syncGfgProfile",()=>$.syncGfgProfile()),w.commands.registerCommand("tuf.leetcodeSignIn",()=>$.leetcodeSignIn()),w.commands.registerCommand("tuf.leetcodeSignOut",()=>$.leetcodeSignOut()),w.commands.registerCommand("tuf.clearCache",()=>$.clearCache()),Qo.registerSetupCommand(w,s,"tuf","TUF")),n(),w.window.activeTextEditor&&o(w.window.activeTextEditor)}function Yo(){}0&&(module.exports={activate,deactivate});
