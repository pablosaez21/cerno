/*!
 * Stockfish.js 19 (c) 2026, Chess.com, LLC
 * https://github.com/nmrugg/stockfish.js
 * License: GPLv3
 *
 * Based on Stockfish (c) T. Romstad, M. Costalba, J. Kiiski, G. Linscott and other contributors.
 * https://github.com/official-stockfish/Stockfish
 *
 * Nets by Chris Bao (sscg13)
 * https://tests.stockfishchess.org/nns?network_name=nn-61e7af4bb97d
 */

(function () {

var IS_ASYNCIFY = 1;
var enginePartsCount = 0;
var isASMEngine = 0;
var engineTotalBytes=1656374;

var Stockfish;
function INIT_ENGINE() {
var Stockfish=(()=>{var _scriptName=globalThis.document?.currentScript?.src;return async function(moduleArg={}){var Module=moduleArg;var aa=!!globalThis.window,ba=!!globalThis.WorkerGlobalScope,h=globalThis.process?.versions?.node&&globalThis.process?.type!="renderer";
typeof global!=="undefined"&&Object.prototype.toString.call(global.process)==="[object process]"&&typeof fetch!=="undefined"&&(typeof XMLHttpRequest==="undefined"&&(global.XMLHttpRequest=function(){var a,b={readyState:0,status:0,onerror:null,onreadystatechange:null,onload:null,open:function(c,d){a=d},send:function(){require("fs").readFile(a,function(c,d){b.readyState=4;c?(console.error(c),b.status=404,b.onerror(c)):(b.status=200,b.response=d,b.onreadystatechange(),b.onload())})}};return b}),fetch=
null);Module.print=function(a){Module.listener?Module.listener(a):console.log(a)};Module.printErr=function(a){Module.listener?Module.listener(a):console.error(a)};Module.terminate=function(){typeof PThread!=="undefined"&&PThread.wa()};var ca=[],da="./this.program",k=(a,b)=>{throw b;};typeof __filename!="undefined"?_scriptName=__filename:ba&&(_scriptName=self.location.href);var p="",ea,r;
if(h){var fs=require("node:fs");p=__dirname+"/";r=a=>{a=fa(a)?new URL(a):a;return fs.readFileSync(a)};ea=async a=>{a=fa(a)?new URL(a):a;return fs.readFileSync(a,void 0)};process.argv.length>1&&(da=process.argv[1].replace(/\\/g,"/"));ca=process.argv.slice(2);k=(a,b)=>{process.exitCode=a;throw b;}}else if(aa||ba){try{p=(new URL(".",_scriptName)).href}catch{}ba&&(r=a=>{var b=new XMLHttpRequest;b.open("GET",a,!1);b.responseType="arraybuffer";b.send(null);return new Uint8Array(b.response)});ea=async a=>
{a=await fetch(a,{credentials:"same-origin"});if(a.ok)return a.arrayBuffer();throw Error(a.status+" : "+a.url);}}var ha=console.log.bind(console),t=console.error.bind(console),u,ia=!1,fa=a=>a.startsWith("file://");function ja(){if(!v?.buffer?.resizable){var a=w.buffer;v=new Int8Array(a);x=new Int16Array(a);y=new Uint8Array(a);A=new Int32Array(a);C=new Uint32Array(a);ka=new Float64Array(a);D=new BigInt64Array(a)}}
function la(a){a=`Aborted(${a})`;t(a);ia=!0;throw new WebAssembly.RuntimeError(a+". Build with -sASSERTIONS for more info.");}var ma;async function na(a){if(!u)try{var b=await ea(a);return new Uint8Array(b)}catch{}if(a==ma&&u)a=new Uint8Array(u);else if(r)a=r(a);else throw"both async and sync fetching of the wasm failed";return a}async function oa(a,b){try{var c=await na(a);return await WebAssembly.instantiate(c,b)}catch(d){t(`failed to asynchronously prepare wasm: ${d}`),la(d)}}
async function pa(a){var b=ma;if(!u&&!h)try{var c=fetch(b,{credentials:"same-origin"});return await WebAssembly.instantiateStreaming(c,a)}catch(d){t(`wasm streaming compile failed: ${d}`),t("falling back to ArrayBuffer instantiation")}return oa(b,a)}class E{name="ExitStatus";constructor(a){this.message=`Program terminated with exit(${a})`;this.status=a}}
var v,A,G=()=>{var a=A[+F>>2];F+=4;return a},qa=(a,b)=>{for(var c=0,d=a.length-1;d>=0;d--){var e=a[d];e==="."?a.splice(d,1):e===".."?(a.splice(d,1),c++):c&&(a.splice(d,1),c--)}if(b)for(;c;c--)a.unshift("..");return a},ra=a=>{var b=a.charAt(0)==="/",c=a.slice(-1)==="/";(a=qa(a.split("/").filter(d=>!!d),!b).join("/"))||b||(a=".");a&&c&&(a+="/");return(b?"/":"")+a},sa=a=>{var b=/^(\/?|)([\s\S]*?)((?:\.{1,2}|[^\/]+?|)(\.[^.\/]*|))(?:[\/]*)$/.exec(a).slice(1);a=b[0];b=b[1];if(!a&&!b)return".";b&&=b.slice(0,
-1);return a+b},ta=()=>{if(h){var a=require("node:crypto");return b=>(a.randomFillSync(b),0)}return b=>(crypto.getRandomValues(b),0)},ua=a=>(ua=ta())(a),va=(...a)=>{for(var b="",c=!1,d=a.length-1;d>=-1&&!c;d--){c=d>=0?a[d]:"/";if(typeof c!="string")throw new TypeError("Arguments to path.resolve must be strings");if(!c)return"";b=c+"/"+b;c=c.charAt(0)==="/"}b=qa(b.split("/").filter(e=>!!e),!c).join("/");return(c?"/":"")+b||"."},wa=globalThis.TextDecoder&&new TextDecoder,H=(a,b=0)=>{var c=b;for(var d=
c+NaN;a[c]&&!(c>=d);)++c;if(c-b>16&&a.buffer&&wa)return wa.decode(a.subarray(b,c));for(d="";b<c;){var e=a[b++];if(e&128){var f=a[b++]&63;if((e&224)==192)d+=String.fromCharCode((e&31)<<6|f);else{var g=a[b++]&63;e=(e&240)==224?(e&15)<<12|f<<6|g:(e&7)<<18|f<<12|g<<6|a[b++]&63;e<65536?d+=String.fromCharCode(e):(e-=65536,d+=String.fromCharCode(55296|e>>10,56320|e&1023))}}else d+=String.fromCharCode(e)}return d},xa=[],ya=a=>{for(var b=0,c=0;c<a.length;++c){var d=a.charCodeAt(c);d<=127?b++:d<=2047?b+=2:
d>=55296&&d<=57343?(b+=4,++c):b+=3}return b},za=(a,b,c,d)=>{if(!(d>0))return 0;var e=c;d=c+d-1;for(var f=0;f<a.length;++f){var g=a.codePointAt(f);if(g<=127){if(c>=d)break;b[c++]=g}else if(g<=2047){if(c+1>=d)break;b[c++]=192|g>>6;b[c++]=128|g&63}else if(g<=65535){if(c+2>=d)break;b[c++]=224|g>>12;b[c++]=128|g>>6&63;b[c++]=128|g&63}else{if(c+3>=d)break;b[c++]=240|g>>18;b[c++]=128|g>>12&63;b[c++]=128|g>>6&63;b[c++]=128|g&63;f++}}b[c]=0;return c-e},Aa=[];
function Ba(a,b){Aa[a]={input:[],output:[],J:b};Ca(a,Da)}
var Da={open(a){var b=Aa[a.node.rdev];if(!b)throw new I(43);a.tty=b;a.seekable=!1},close(a){a.tty.J.fsync(a.tty)},fsync(a){a.tty.J.fsync(a.tty)},read(a,b,c,d){if(!a.tty||!a.tty.J.X)throw new I(60);for(var e=0,f=0;f<d;f++){try{var g=a.tty.J.X(a.tty)}catch(l){throw new I(29);}if(g===void 0&&!e)throw new I(6);if(g===null||g===void 0)break;e++;b[c+f]=g;if(g===10)break}e&&(a.node.atime=Date.now());return e},write(a,b,c,d){if(!a.tty||!a.tty.J.U)throw new I(60);try{for(var e=0;e<d;e++)a.tty.J.U(a.tty,b[c+
e])}catch(f){throw new I(29);}d&&(a.node.mtime=a.node.ctime=Date.now());return e}},Ea={X(){a:{if(!xa.length){var a=null;if(h){var b=Buffer.alloc(256),c=0,d=process.stdin.fd;try{c=fs.readSync(d,b,0,256)}catch(e){if(e.toString().includes("EOF"))c=0;else throw e;}c>0&&(a=b.slice(0,c).toString("utf-8"))}else globalThis.window?.prompt&&(a=window.prompt("Input: "),a!==null&&(a+="\n"));if(!a){a=null;break a}b=Array(ya(a)+1);a=za(a,b,0,b.length);b.length=a;xa=b}a=xa.shift()}return a},U(a,b){b===null||b===
10?(ha(H(a.output)),a.output=[]):b!=0&&a.output.push(b)},fsync(a){a.output?.length>0&&(ha(H(a.output)),a.output=[])},fa(){return{pa:25856,ra:5,oa:191,qa:35387,na:[3,28,127,21,4,0,1,0,17,19,26,0,18,15,23,22,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]}},ga(){return 0},ha(){return[24,80]}},Fa={U(a,b){b===null||b===10?(t(H(a.output)),a.output=[]):b!=0&&a.output.push(b)},fsync(a){a.output?.length>0&&(t(H(a.output)),a.output=[])}},J={H:null,I(){return J.createNode(null,"/",16895,0)},createNode(a,b,c,d){if((c&61440)===
24576||(c&61440)===4096)throw new I(63);J.H||(J.H={dir:{node:{L:J.B.L,K:J.B.K,lookup:J.B.lookup,N:J.B.N,rename:J.B.rename,unlink:J.B.unlink,rmdir:J.B.rmdir,readdir:J.B.readdir,symlink:J.B.symlink},stream:{G:J.A.G}},file:{node:{L:J.B.L,K:J.B.K},stream:{G:J.A.G,read:J.A.read,write:J.A.write,Z:J.A.Z,aa:J.A.aa}},link:{node:{L:J.B.L,K:J.B.K,readlink:J.B.readlink},stream:{}},W:{node:{L:J.B.L,K:J.B.K},stream:Ga}});c=Ha(a,b,c,d);(c.mode&61440)===16384?(c.B=J.H.dir.node,c.A=J.H.dir.stream,c.C={}):(c.mode&
61440)===32768?(c.B=J.H.file.node,c.A=J.H.file.stream,c.D=0,c.C=J.da??(J.da=new Uint8Array(0))):(c.mode&61440)===40960?(c.B=J.H.link.node,c.A=J.H.link.stream):(c.mode&61440)===8192&&(c.B=J.H.W.node,c.A=J.H.W.stream);c.atime=c.mtime=c.ctime=Date.now();a&&(a.C[b]=c,a.atime=a.mtime=a.ctime=c.atime);return c},B:{L(a){var b={};b.dev=(a.mode&61440)===8192?a.id:1;b.ino=a.id;b.mode=a.mode;b.nlink=1;b.uid=0;b.gid=0;b.rdev=a.rdev;(a.mode&61440)===16384?b.size=4096:(a.mode&61440)===32768?b.size=a.D:(a.mode&
61440)===40960?b.size=a.link.length:b.size=0;b.atime=new Date(a.atime);b.mtime=new Date(a.mtime);b.ctime=new Date(a.ctime);b.blksize=4096;b.blocks=Math.ceil(b.size/b.blksize);return b},K(a,b){for(var c of["mode","atime","mtime","ctime"])b[c]!=null&&(a[c]=b[c]);b.size!==void 0&&(b=b.size,a.D!=b&&(c=a.C,a.C=new Uint8Array(b),a.C.set(c.subarray(0,Math.min(b,a.D))),a.D=b))},lookup(){J.P||(J.P=new I(44),J.P.stack="<generic error, no stack>");throw J.P;},N(a,b,c,d){return J.createNode(a,b,c,d)},rename(a,
b,c){try{var d=K(b,c)}catch(f){}if(d){if((a.mode&61440)===16384)for(var e in d.C)throw new I(55);e=Ia(d.parent.id,d.name);if(L[e]===d)L[e]=d.M;else for(e=L[e];e;){if(e.M===d){e.M=d.M;break}e=e.M}}delete a.parent.C[a.name];b.C[c]=a;a.name=c;b.ctime=b.mtime=a.parent.ctime=a.parent.mtime=Date.now()},unlink(a,b){delete a.C[b];a.ctime=a.mtime=Date.now()},rmdir(a,b){var c=K(a,b),d;for(d in c.C)throw new I(55);delete a.C[b];a.ctime=a.mtime=Date.now()},readdir(a){return[".","..",...Object.keys(a.C)]},symlink(a,
b,c){a=J.createNode(a,b,41471,0);a.link=c;return a},readlink(a){if((a.mode&61440)!==40960)throw new I(28);return a.link}},A:{read(a,b,c,d,e){if(e>=a.node.D)return 0;d=Math.min(a.node.D-e,d);b.set(a.node.C.subarray(e,e+d),c);return d},write(a,b,c,d,e,f){b.buffer===v.buffer&&(f=!1);if(!d)return 0;a=a.node;a.mtime=a.ctime=Date.now();if(f)a.C=b.subarray(c,c+d),a.D=d;else if(a.D||e){f=e+d;var g=a.C.length;g>=f||(f=Math.max(f,g*(g<1048576?2:1.125)>>>0),g&&(f=Math.max(f,256)),g=a.C.subarray(0,a.D),a.C=new Uint8Array(f),
a.C.set(g));a.C.set(b.subarray(c,c+d),e);a.D=Math.max(a.D,e+d)}else a.C=b.slice(c,c+d),a.D=d;return d},G(a,b,c){c===1?b+=a.position:c===2&&(a.node.mode&61440)===32768&&(b+=a.node.D);if(b<0)throw new I(28);return b},Z(a,b,c,d,e){if((a.node.mode&61440)!==32768)throw new I(43);a=a.node.C;if(e&2||a.buffer!==v.buffer){d=!0;la();e=void 0;if(!e)throw new I(48);if(a){if(c>0||c+b<a.length)a.subarray?a=a.subarray(c,c+b):a=Array.prototype.slice.call(a,c,c+b);v.set(a,e)}}else d=!1,e=a.byteOffset;return{va:e,
ma:d}},aa(a,b,c,d){J.A.write(a,b,0,d,c,!1);return 0}}},Ja=a=>{var b=0;a&&(b|=365);return b},Ka=null,La={},M=[],Ma=1,L=null,Na=!1,Oa=!0,I=class{name="ErrnoError";constructor(a){this.F=a}},Pa=class{shared={};node=null;get flags(){return this.shared.flags}set flags(a){this.shared.flags=a}get position(){return this.shared.position}set position(a){this.shared.position=a}},Qa=class{B={};A={};O=null;listeners=null;V=0;constructor(a,b,c,d){a||=this;this.parent=a;this.I=a.I;this.id=Ma++;this.name=b;this.mode=
c;this.rdev=d;this.atime=this.mtime=this.ctime=Date.now()}get read(){return(this.mode&365)===365}set read(a){a?this.mode|=365:this.mode&=-366}get write(){return(this.mode&146)===146}set write(a){a?this.mode|=146:this.mode&=-147}ka(){if(this.listeners){var a;for(b of this.listeners)b.exclusive?(a||=[]).push(b):b.ba(32);if(a){var b=(this.V||0)%a.length;this.V=b+1;a[b].ba(32)}}}};
function N(a,b={}){if(!a)throw new I(44);b.S??(b.S=!0);a.charAt(0)==="/"||(a="//"+a);var c=0;a:for(;c<40;c++){a=a.split("/").filter(l=>!!l);for(var d=Ka,e="/",f=0;f<a.length;f++){var g=f===a.length-1;if(g&&b.parent)break;if(a[f]!==".")if(a[f]==="..")if(e=sa(e),d===d.parent){a=e+"/"+a.slice(f+1).join("/");c--;continue a}else d=d.parent;else{e=ra(e+"/"+a[f]);try{d=K(d,a[f])}catch(l){if(l?.F===44&&g&&b.ja)return{path:e};throw l;}!d.O||g&&!b.S||(d=d.O.root);if((d.mode&61440)===40960&&(!g||b.R)){if(!d.B.readlink)throw new I(52);
d=d.B.readlink(d);d.charAt(0)==="/"||(d=sa(e)+"/"+d);a=d+"/"+a.slice(f+1).join("/");continue a}}}return{path:e,node:d}}throw new I(32);}function Ia(a,b){for(var c=0,d=0;d<b.length;d++)c=(c<<5)-c+b.charCodeAt(d)|0;return(a+c>>>0)%L.length}function K(a,b){var c=(a.mode&61440)===16384?(c=O(a,"x"))?c:a.B.lookup?0:2:54;if(c)throw new I(c);for(c=L[Ia(a.id,b)];c;c=c.M){var d=c.name;if(c.parent.id===a.id&&d===b)return c}return a.B.lookup(a,b)}
function Ha(a,b,c,d){a=new Qa(a,b,c,d);b=Ia(a.parent.id,a.name);a.M=L[b];return L[b]=a}function O(a,b){return Oa?0:b.includes("r")&&!(a.mode&292)||b.includes("w")&&!(a.mode&146)||b.includes("x")&&!(a.mode&73)?2:0}function Ra(a,b){if((a.mode&61440)!==16384)return 54;try{return K(a,b),20}catch(c){}return O(a,"wx")}function P(a){a=M[a];if(!a)throw new I(8);return a}function Sa(a,b=-1){a=Object.assign(new Pa,a);if(b==-1)a:{for(b=0;b<=4096;b++)if(!M[b])break a;throw new I(33);}a.fd=b;return M[b]=a}
function Ta(a,b=-1){a=Sa(a,b);a.A?.ta?.(a);return a}function Xa(a,b){var c=void 0,d=c?null:a;c??=a.B.K;if(!c)throw new I(63);try{c(d,b)}catch(e){if(e instanceof RangeError)throw new I(22);throw e;}}var Ga={open(a){a.A=La[a.node.rdev].A;a.A.open?.(a)},G(){throw new I(70);}};function Ca(a,b){La[a]={A:b}}
function Ya(a,b){var c=b==="/";if(c&&Ka)throw new I(10);if(!c&&b){var d=N(b,{S:!1});b=d.path;d=d.node;if(d.O)throw new I(10);if((d.mode&61440)!==16384)throw new I(54);}b={type:a,ua:{},$:b,ia:[]};a=a.I(b);a.I=b;b.root=a;c?Ka=a:d&&(d.O=b,d.I&&d.I.ia.push(b))}function Za(a,b,c){var d=N(a,{parent:!0}).node;a=a&&a.match(/([^\/]+|\/)\/*$/)[1];if(!a)throw new I(28);if(a==="."||a==="..")throw new I(20);var e=Ra(d,a);if(e)throw new I(e);if(!d.B.N)throw new I(63);return d.B.N(d,a,b,c)}
function Q(a){return Za(a,16895,0)}function R(a,b,c){typeof c=="undefined"&&(c=b,b=438);Za(a,b|8192,c)}function $a(a,b){if(!va(a))throw new I(44);var c=N(b,{parent:!0}).node;if(!c)throw new I(44);b=b&&b.match(/([^\/]+|\/)\/*$/)[1];var d=Ra(c,b);if(d)throw new I(d);if(!c.B.symlink)throw new I(63);c.B.symlink(c,b,a)}
function S(a,b,c=438){if(a==="")throw new I(44);if(typeof b=="string"){var d={r:0,"r+":2,w:577,"w+":578,a:1089,"a+":1090}[b];if(typeof d=="undefined")throw Error(`Unknown file open mode: ${b}`);b=d}c=b&64?c&4095|32768:0;if(typeof a=="object")d=a;else{var e=a.endsWith("/");var f=N(a,{R:!(b&131072),ja:!0});d=f.node;a=f.path}f=!1;if(b&64)if(d){if(b&128)throw new I(20);}else{if(e)throw new I(31);d=Za(a,c|511,0);f=!0}if(!d)throw new I(44);(d.mode&61440)===8192&&(b&=-513);if(b&65536&&(d.mode&61440)!==16384)throw new I(54);
if(!f&&(d?(d.mode&61440)===40960?e=32:(e=["r","w","rw"][b&3],b&512&&(e+="w"),e=(d.mode&61440)===16384&&(e!=="r"||b&576)?31:O(d,e)):e=44,e))throw new I(e);if(b&512&&!f){e=d;e=typeof e=="string"?N(e,{R:!0}).node:e;if((e.mode&61440)===16384)throw new I(31);if((e.mode&61440)!==32768)throw new I(28);if(a=O(e,"w"))throw new I(a);Xa(e,{size:0,timestamp:Date.now()})}a:{for(e=d;;){if(e===e.parent){e=e.I.$;var g=g?e[e.length-1]!=="/"?`${e}/${g}`:e+g:e;break a}g=g?`${e.name}/${g}`:e.name;e=e.parent}g=void 0}b=
Sa({node:d,path:g,flags:b&-131713,seekable:!0,position:0,A:d.A,la:[],error:!1});b.A.open&&b.A.open(b);f&&(c&=511,d=typeof d=="string"?N(d,{R:!0}).node:d,Xa(d,{mode:c&4095|d.mode&-4096,ctime:Date.now(),sa:void 0}));return b}function ab(a,b,c){if(a.fd===null)throw new I(8);if(!a.seekable||!a.A.G)throw new I(70);if(c!=0&&c!=1&&c!=2)throw new I(28);a.position=a.A.G(a,b,c);a.la=[]}
function bb(a,b,c,d){var e=void 0;if(d<0||e<0)throw new I(28);if(a.fd===null)throw new I(8);if((a.flags&2097155)===0)throw new I(8);if((a.node.mode&61440)===16384)throw new I(31);if(!a.A.write)throw new I(28);a.seekable&&a.flags&1024&&ab(a,0,2);var f=typeof e!="undefined";if(!f)e=a.position;else if(!a.seekable)throw new I(70);b=a.A.write(a,b,c,d,e,void 0);f||(a.position+=b);return b}
function T(a,b){a=ra("/dev/"+a);var c=Ja(!!b);T.Y??(T.Y=64);var d=T.Y++<<8|0;Ca(d,{open(e){e.seekable=!1},close(){},read(e,f,g,l){for(var n=0,m=0;m<l;m++){try{var q=b()}catch(B){throw new I(29);}if(q===void 0&&!n)throw new I(6);if(q===null||q===void 0)break;n++;f[g+m]=q}n&&(e.node.atime=Date.now());return n},write(e,f,g,l){for(var n=0;n<l;n++)try{(void 0)(f[g+n])}catch(m){throw new I(29);}l&&(e.node.mtime=e.node.ctime=Date.now());return n}});R(a,c,d)}
var U={},y,C,D,F=void 0,x,V={},cb=a=>{if(!ia)try{a()}catch(b){b instanceof E||b=="unwind"||k(1,b)}finally{}},db=[],ka,eb={},gb=()=>{if(!fb){var a={USER:"web_user",LOGNAME:"web_user",PATH:"/",PWD:"/",HOME:"/home/web_user",LANG:(globalThis.navigator?.language??"C").replace("-","_")+".UTF-8",_:da},b;for(b in eb)eb[b]===void 0?delete a[b]:a[b]=eb[b];var c=[];for(b in a)c.push(`${b}=${a[b]}`);fb=c}return fb},fb,hb=a=>{var b=ya(a)+1,c=W(b);za(a,y,c,b);return c};L=Array(4096);Ya(J,"/");Q("/tmp");Q("/home");
Q("/home/web_user");(function(){Q("/dev");Ca(259,{read:()=>0,write:(d,e,f,g)=>g,G:()=>0});R("/dev/null",259);Ba(1280,Ea);Ba(1536,Fa);R("/dev/tty",1280);R("/dev/tty1",1536);var a=new Uint8Array(1024),b=0,c=()=>{b||(ua(a),b=a.byteLength);return a[--b]};T("random",c);T("urandom",c);Q("/dev/shm");Q("/dev/shm/tmp")})();
(function(){Q("/proc");var a=Q("/proc/self");Q("/proc/self/fd");Ya({I(){var b=Ha(a,"fd",16895,73);b.A={G:J.A.G};b.B={lookup(c,d){c=+d;var e=P(c);c={parent:null,I:{$:"fake"},B:{readlink:()=>e.path},id:c+1};return c.parent=c},readdir(){return Array.from(M.entries()).filter(([,c])=>c).map(([c])=>c.toString())}};return b}},"/proc/self/fd")})();Module.print&&(ha=Module.print);Module.printErr&&(t=Module.printErr);Module.wasmBinary&&(u=Module.wasmBinary);
Module.ccall=(a,b,c,d)=>{var e={string:m=>{var q=0;m!==null&&m!==void 0&&m!==0&&(q=hb(m));return q},array:m=>{var q=W(m.length);v.set(m,q);return q}};a=Module["_"+a];var f=[],g=0;if(d)for(var l=0;l<d.length;l++){var n=e[c[l]];n?(g||=ib(),f[l]=n(d[l])):f[l]=d[l]}c=a(...f);return c=function(m){g&&jb(g);return b==="string"?m?H(y,m):"":b==="boolean"?!!m:m}(c)};
var kb={1222568:()=>{try{Module.onDoneSearching()}catch(a){}}},lb,mb,jb,W,ib,w,ob={b:function(a,b,c){F=c;try{var d=P(a);switch(b){case 0:var e=G();if(e<0)break;for(;M[e];)e++;return Ta(d,e).fd;case 1:case 2:return 0;case 3:return d.flags;case 4:return e=G(),d.flags=d.flags&-289793|e&289792,0;case 12:return e=G(),x[e+0>>1]=2,0;case 13:case 14:return 0}return-28}catch(f){if(typeof U=="undefined"||f.name!=="ErrnoError")throw f;return-f.F}},d:function(a,b,c){F=c;try{var d=P(a);switch(b){case 21509:return d.tty?
0:-59;case 21505:if(!d.tty)return-59;if(d.tty.J.fa){a=[3,28,127,21,4,0,1,0,17,19,26,0,18,15,23,22,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0];var e=G();A[e>>2]=25856;A[e+4>>2]=5;A[e+8>>2]=191;A[e+12>>2]=35387;for(var f=0;f<32;f++)v[e+f+17]=a[f]||0}return 0;case 21510:case 21511:case 21512:return d.tty?0:-59;case 21506:case 21507:case 21508:if(!d.tty)return-59;if(d.tty.J.ga)for(e=G(),a=[],f=0;f<32;f++)a.push(v[e+f+17]);return 0;case 21519:if(!d.tty)return-59;e=G();return A[e>>2]=0;case 21520:return d.tty?-28:
-59;case 21537:case 21531:e=G();if(!d.A.ea)throw new I(59);return d.A.ea(d,b,e);case 21523:if(!d.tty)return-59;d.tty.J.ha&&(f=[24,80],e=G(),x[e>>1]=f[0],x[e+2>>1]=f[1]);return 0;case 21524:return d.tty?0:-59;case 21515:return d.tty?0:-59;default:return-28}}catch(g){if(typeof U=="undefined"||g.name!=="ErrnoError")throw g;return-g.F}},e:function(a,b,c,d){F=d;try{b=b?H(y,b):"";var e=b;if(e.charAt(0)==="/")b=e;else{var f=a===-100?"/":P(a).path;if(e.length==0)throw new I(44);b=f+"/"+e}var g=d?G():0;c&
64&&(g&=-19);return S(b,c,g).fd}catch(l){if(typeof U=="undefined"||l.name!=="ErrnoError")throw l;return-l.F}},j:()=>la(""),i:()=>{},k:(a,b)=>{V[a]&&(clearTimeout(V[a].id),delete V[a]);if(!b)return 0;var c=setTimeout(()=>{delete V[a];cb(()=>mb(a,performance.now()))},b);V[a]={id:c,xa:b};return 0},f:function(a,b,c){if(!(a>=0&&a<=3))return 28;D[c>>3]=BigInt(Math.round((a===0?Date.now():performance.now())*1E3*1E3));return 0},q:(a,b,c)=>{db.length=0;for(var d;d=y[b++];){var e=d!=105;e&=d!=112;c+=e&&c%8?
4:0;db.push(d==112?C[c>>2]:d==106?D[c>>3]:d==105?A[c>>2]:ka[c>>3]);c+=e?8:4}return kb[a](...db)},g:a=>{var b=y.length;a>>>=0;if(a>2147483648)return!1;for(var c=1;c<=4;c*=2){var d=b*(1+.2/c);d=Math.min(d,a+100663296);a:{d=(Math.min(2147483648,Math.ceil(Math.max(a,d)/65536)*65536)-w.buffer.byteLength+65535)/65536|0;try{w.grow(d);ja();var e=1;break a}catch(f){}e=void 0}if(e)return!0}return!1},l:(a,b)=>{var c=0,d=0,e;for(e of gb()){var f=b+c;C[a+d>>2]=f;c+=za(e,y,f,Infinity)+1;d+=4}return 0},m:(a,b)=>
{var c=gb();C[a>>2]=c.length;a=0;for(var d of c)a+=ya(d)+1;C[b>>2]=a;return 0},a:a=>{k(a,new E(a))},c:function(a){try{var b=P(a);if(b.fd===null)throw new I(8);b.T&&(b.T=null);b.node?.ka();try{b.A.close&&b.A.close(b)}catch(c){throw c;}finally{M[b.fd]=null}b.fd=null;return 0}catch(c){if(typeof U=="undefined"||c.name!=="ErrnoError")throw c;return c.F}},p:function(a,b,c,d){try{a:{var e=P(a);a=b;for(var f,g=b=0;g<c;g++){var l=C[a>>2],n=C[a+4>>2];a+=8;try{var m=e,q=l,B=n,X=f,nb=v;if(B<0||X<0)throw new I(28);
if(m.fd===null)throw new I(8);if((m.flags&2097155)===1)throw new I(8);if((m.node.mode&61440)===16384)throw new I(31);if(!m.A.read)throw new I(28);var Ua=typeof X!="undefined";if(!Ua)X=m.position;else if(!m.seekable)throw new I(70);var Va=m.A.read(m,nb,q,B,X);Ua||(m.position+=Va);var Y=Va}catch(z){if(b>0&&z instanceof I&&(z.F==6||z.F==6))break;throw z;}if(Y<0){var Wa=-1;break a}b+=Y;if(Y<n)break;typeof f!="undefined"&&(f+=Y)}Wa=b}C[d>>2]=Wa;return 0}catch(z){if(typeof U=="undefined"||z.name!=="ErrnoError")throw z;
return z.F}},n:function(a,b,c,d){b=b<-9007199254740992||b>9007199254740992?NaN:Number(b);try{if(isNaN(b))return 22;var e=P(a);ab(e,b,c);D[d>>3]=BigInt(e.position);e.T&&!b&&c===0&&(e.T=null);return 0}catch(f){if(typeof U=="undefined"||f.name!=="ErrnoError")throw f;return f.F}},o:function(a,b,c,d){try{var e=P(a);a=b;if(c==1)var f=bb(e,v,C[a>>2],C[a+4>>2]);else{for(var g=b=0,l=a;g<c;g++,l+=8)b+=C[l+4>>2];var n=new Uint8Array(b);for(g=l=0;g<c;g++,a+=8){var m=C[a>>2],q=C[a+4>>2];n.set(y.subarray(m,m+q),
l);l+=q}f=bb(e,n,0,b)}C[d>>2]=f;return 0}catch(B){if(typeof U=="undefined"||B.name!=="ErrnoError")throw B;return B.F}},h:a=>{k(a,new E(a))}};function pb(a=[]){var b=lb;a.unshift(da);var c=a.length,d=W((c+1)*4),e=d,f;for(f of a)C[e>>2]=hb(f),e+=4;C[e>>2]=0;try{var g=b(c,d);k(g,new E(g))}catch(l){l instanceof E||l=="unwind"||k(1,l)}}var Z;
Z=await (async function(){function a(d){d=Z=d.exports;lb=Module._main=d.t;Module._command=d.u;Module._isSearching=d.v;mb=d.w;jb=d.x;W=d.y;ib=d.z;w=d.r;ja();return Z}var b={a:ob},c=Module.instantiateWasm;if(c)return new Promise(d=>{c(b,e=>d(a(e)))});ma??=Module.locateFile?Module.locateFile("stockfish.wasm",p):p+"stockfish.wasm";return function(d){return a(d.instance)}(await pa(b))}());
await (async function(a=ca){ia||(Module.noFSInit||Na||(Na=!0,$a("/dev/tty","/dev/stdin"),$a("/dev/tty","/dev/stdout"),$a("/dev/tty1","/dev/stderr"),S("/dev/stdin",0),S("/dev/stdout",1),S("/dev/stderr",1)),Z.s(),Oa=!1,pb(a))}());
;return Module}})();if(typeof exports==="object"&&typeof module==="object"){module.exports=Stockfish;module.exports.default=Stockfish}else if(typeof define==="function"&&define["amd"])define([],()=>Stockfish);
return Stockfish;
}

///NOTE: Since emscripten 3.1.58, pthread workers no longer use a separate
///worker.js file. They load this very script, and are detected by the
///"em-pthread" worker name (web) or workerData (Node.js). Emscripten's
///built-in runtime bootstraps them: it receives the shared wasm module and
///memory via postMessage and runs the thread entry point itself.
///
///That bootstrap lives at the top level of the generated module
///(`isPthread && Stockfish()`), which we wrap inside INIT_ENGINE(). In a
///pthread worker nothing else calls INIT_ENGINE(), so we must call it here;
///doing so runs the module and registers the worker's onmessage handler,
///after which it idles until the main thread posts the load/run commands.
var isPthreadWorker = (typeof globalThis !== "undefined" && typeof globalThis.name === "string" && globalThis.name.indexOf("em-pthread") === 0) ||
    (typeof global !== "undefined" && Object.prototype.toString.call(global.process) === "[object process]" && require("node:worker_threads").workerData === "em-pthread");

if (isPthreadWorker) {
    /// Pthread worker: create the module to run the built-in bootstrap.
    INIT_ENGINE();
/// Is it a web worker?
} else if (typeof onmessage !== "undefined" && (typeof window === "undefined" || typeof window.document === "undefined") || typeof global !== "undefined" && Object.prototype.toString.call(global.process) === "[object process]") {
    (function ()
    {
        var isNode = typeof global !== "undefined" && Object.prototype.toString.call(global.process) === "[object process]";
        var engine = {};
        var startUpQueue = [];
        var queue = [];
        var wasmPath;
        var queueTimer;
        
        function completer(line)
        {
            var completions = [
                "compiler",
                "d",
                "eval",
                "flip",
                "go ",
                "isready",
                "ponderhit",
                "position fen ",
                "position startpos",
                "position startpos moves ",
                "quit",
                "setoption name Clear Hash value true",
                "setoption name Hash value ",
                "setoption name Minimum Thinking Time value ",
                "setoption name Move Overhead value ",
                "setoption name MultiPV value ",
                "setoption name Ponder value ",
                "setoption name Skill Level value ",
                "setoption name Slow Mover value ",
                "setoption name Threads value ",
                "setoption name UCI_Chess960 value false",
                "setoption name UCI_Chess960 value true",
                "setoption name UCI_LimitStrength value true",
                "setoption name UCI_LimitStrength value false",
                "setoption name UCI_Elo value ",
                "setoption name UCI_ShowWDL value true",
                "setoption name UCI_ShowWDL value false",
                "setoption name nodestime value ",
                "stop",
                "uci",
                "ucinewgame"
            ];
            var completionsMid = [
                "binc ",
                "btime ",
                "confidence ",
                "depth ",
                "infinite ",
                "mate ",
                "maxdepth ",
                "maxtime ",
                "mindepth ",
                "mintime ",
                "moves ", /// for position fen ... moves
                "movestogo ",
                "movetime ",
                "ponder ",
                "searchmoves ",
                "shallow ",
                "winc ",
                "wtime "
            ];
            
            function filter(c)
            {
                return c.toLowerCase().indexOf(line.toLowerCase()) === 0;
            }
            
            /// This looks for completions starting at the very beginning of the line.
            /// If the user has typed nothing, it will match everything.
            var hits = completions.filter(filter);
            
            if (!hits.length) {
                /// Just get the last word.
                line = line.replace(/^.*\s/, "");
                if (line) {
                    /// Find completion mid line too.
                    hits = completionsMid.filter(filter);
                } else {
                    /// If no word has been typed, show all options.
                    hits = completionsMid;
                }
            }
            
            return [hits, line];
        }
        
        function sendCommand(cmd)
        {
            ///NOTE: The single-threaded engine (IS_ASYNCIFY truthy) uses the
            ///on-demand command() ccall; ASYNCIFY suspends/resumes around any
            ///blocking work, and main() has already returned. The multithreaded
            ///engine pushes commands onto the glue queue (uci() in glue.cpp),
            ///which uciP->loop() on the (proxy) main thread consumes.
            var fn = IS_ASYNCIFY ? "command" : "uci";
            engine.ccall(fn, null, ["string"], [cmd]);
            ///NOTE: The engine must be fully initialized before we can close the Pthreads. so we have to check this here, not in onmessage.sendCommand
            if (cmd === "quit") {
                /// Close the Pthreads.
                try {
                    engine.terminate();
                } catch (e) {}
                try {
                    self.close();
                } catch (e) {}
                try {
                    process.exit();
                } catch (e) {}
            }
            return true;
        }
        
        function processQueue()
        {
            while (queue.length && (!engine._isSearching || !engine._isSearching())) {
                sendCommand(queue.shift());
            }
        }
        
        function processCommand(cmd)
        {
            cmd = cmd.trim();
            /// Certain commands need to be blocked.
            if (cmd.substring(0, 2) === "go" || cmd.substring(0, 9) === "setoption" || cmd.substring(0, 10) === "ucinewgame") {
                queue.push(cmd);
            } else {
                sendCommand(cmd);
            }
            processQueue();
        }
        
        function processStartUpQueue()
        {
            var i = 0;
            (function loop()
            {
                var cmd;
                while (i < startUpQueue.length) {
                    cmd = startUpQueue[i++];
                    if (cmd.startsWith("sleep ")) {
                        return setTimeout(loop, cmd.slice(6));
                    } else {
                        processCommand(cmd);
                    }
                }
            }());
        }
        
        function checkIfReady()
        {
            if (engine._isReady && !engine._isReady()) {
                return setTimeout(checkIfReady, 10);
            }
            
            if (!IS_ASYNCIFY) {
                engine.onDoneSearching = processQueue;
            } else {
                /// Without ASYNCIFY a search is synchronous: processQueue goes on by itself after it.
                engine.onDoneSearching = function () {};
            }
            engine.processCommand = processCommand;
            if (startUpQueue.length) {
                processStartUpQueue();
            }
        }
        
        if (isNode) {
            /// Was it called directly?
            ///NOTE: Node.js v14-19 needs --experimental-wasm-threads --experimental-wasm-simd
            
            (function ()
            {
                var p = require("path");
                
                wasmPath = p.join(__dirname, p.basename(__filename, p.extname(__filename)) + ".wasm");
                engine = {
                    locateFile: function (path)
                    {
                        if (path.indexOf(".wasm") > -1) {
                            if (path.indexOf(".wasm.map") > -1) {
                                /// Set the path to the wasm map.
                                return wasmPath + ".map"
                            }
                            /// Set the path to the wasm binary.
                            return wasmPath;
                        }
                        /// Set path to worker
                        
                        return __filename;
                    },
                    listener: function onMessage(line)
                    {
                        process.stdout.write(line + "\n");
                    },
                };
                
                if (enginePartsCount > 0) {
                    /// Prepare the wasm data because it is in parts.
                    engine.wasmBinary = (function assembleWASM()
                    {
                        var fs = require("fs");
                        var ext = p.extname(wasmPath);
                        var basename = wasmPath.slice(0, -ext.length);
                        var i;
                        var buffers = [];
                        
                        for (i = 0; i < enginePartsCount; ++i) {
                            buffers.push(fs.readFileSync(basename + "-part-" + i + ".wasm"));
                        }
                        
                        return Buffer.concat(buffers);
                    }());
                }
            }());
            
            startUpQueue = process.argv.slice(2);
            
            /// Was this executed directly?
            if (require.main === module) {
                INIT_ENGINE()(engine).then(checkIfReady);
                
                require("readline").createInterface({
                    input: process.stdin,
                    output: process.stdout,
                    completer: completer,
                    historySize: 100,
                }).on("line", function online(cmd)
                {
                    if (cmd) {
                        if (engine.processCommand) {
                            engine.processCommand(cmd);
                        } else {
                            startUpQueue.push(cmd);
                        }
                        if (cmd === "quit") {
                            process.exit();
                        }
                    }
                }).on("close", function onend()
                {
                    process.exit();
                }).setPrompt("");
            } else {
                module.exports = function initSF()
                {
                    INIT_ENGINE()(engine).then(checkIfReady);
                    engine.processCommand = function (cmd)
                    {
                        startUpQueue.push(cmd);
                    };
                    return engine;
                };
            }
        } else {
            (function ()
            {
                var progressPort;
                
                function formatSpeed(bytesPerSec)
                {
                    if (bytesPerSec < 1024) {
                        return Math.round(bytesPerSec) + " B/s";
                    }
                    if (bytesPerSec < 1048576) {
                        return (bytesPerSec / 1024).toFixed(1) + " KB/s";
                    }
                    return (bytesPerSec / 1048576).toFixed(1) + " MB/s";
                }
                
                function formatEta(s)
                {
                    if (!s || s < 0) {
                        return "";
                    }
                    if (s < 60) {
                        return Math.ceil(s) + " sec";
                    }
                    return Math.round(s / 60) + " min";
                }
                
                function calcProgressData(loaded, total, startTime)
                {
                    /// To avoid dividing by zero, we round up to 1 ms.
                    var elapsed = (Date.now() - startTime) || 1;
                    var speedBytesPerSec = loaded / (elapsed / 1000);
                    var eta = 0;
                    
                    if (speedBytesPerSec > 0 && loaded < total) {
                        eta = (total - loaded) / speedBytesPerSec;
                    }
                    
                    return {
                        percent: loaded / total,
                        loaded: loaded,
                        total: total,
                        speedBytesPerSec: speedBytesPerSec,
                        speedText: formatSpeed(speedBytesPerSec),
                        eta: eta,
                        etaText: formatEta(eta),
                    };
                }
                
                function loadSplitEngine(onLoaded)
                {
                    function fetchBinary(path, cb, onProg)
                    {
                        var req = new XMLHttpRequest();
                        
                        req.open("GET", path);
                        req.setRequestHeader("Content-Type", "application/octet-stream");
                        req.responseType = "blob";
                        
                        req.send();
                        
                        req.onload = function ()
                        {
                            if (req.status >= 400) {
                                throw new Error("ERROR " + req.status + ": Unable to download " + path);
                            } else {
                                cb(req.response);
                            }
                        };
                        req.onerror = function (err)
                        {
                            throw err;
                        };
                        
                        req.onprogress = onProg;
                    }
                    
                    function loadParts(totalParts)
                    {
                        var doneCount = 0;
                        var i;
                        var parts = [];
                        var ext = wasmPath.slice((wasmPath.lastIndexOf(".") - 1 >>> 0) + 1);
                        var basename = wasmPath.slice(0, -ext.length);
                        var progress = [];
                        var startTime = Date.now();
                        
                        function createOnDownload(num)
                        {
                            return function onDownload(data)
                            {
                                var wasmBlob;
                                ++doneCount;
                                parts[num] = data;
                                if (doneCount === totalParts) {
                                    wasmBlob = URL.createObjectURL(new Blob(parts, {type: "application/wasm"}));
                                    onLoaded(wasmBlob);
                                }
                            };
                        }
                        
                        function updateProgress()
                        {
                            var loaded = 0;
                            progress.forEach(function (el)
                            {
                                loaded += el.loaded;
                            });
                            var data = calcProgressData(loaded, engineTotalBytes, startTime);
                            progressPort.postMessage(data);
                            if (data.percent === 1) {
                                progressPort.close();
                                progressPort = null;
                            }
                        }
                        
                        function createOnProgress(num)
                        {
                            progress[num] = {
                                total: 0,
                                loaded: 0,
                            };
                            return function onProg(e)
                            {
                                progress[num].total = e.total;
                                progress[num].loaded = e.loaded;
                                if (progressPort) {
                                    updateProgress();
                                }
                            }
                        }
                        for (i = 0; i < totalParts; ++i) {
                            fetchBinary(basename + "-part-" + i + ext, createOnDownload(i), createOnProgress(i));
                        }
                    }
                    loadParts(enginePartsCount);
                }
                
                var args = self.location.hash.substr(1).split(",");
                wasmPath = decodeURIComponent(args[0] || location.origin + location.pathname.replace(/\.js$/i, ".wasm"));
                
                if (enginePartsCount > 0) {
                    loadSplitEngine(beginEngineInitialization);
                } else {
                    beginEngineInitialization();
                }
                
                function beginEngineInitialization(wasmBlob)
                {
                    engine = {
                        locateFile: function (path)
                        {
                            if (path.indexOf(".wasm") > -1) {
                                if (path.indexOf(".wasm.map") > -1) {
                                    /// Set the path to the wasm map.
                                    return wasmPath + ".map"
                                }
                                /// Set the path to the wasm binary.
                                return wasmBlob || wasmPath;
                            }
                            /// Pthread workers load this very script.
                            return self.location.href;
                        },
                        listener: function onMessage(line)
                        {
                            postMessage(line);
                        },
                    };
                    
                    /// If the WASM file is not split, we can process the bytecode while streaming it with WebAssembly.instantiateStreaming().
                    if (!enginePartsCount) {
                        var updateTimer;
                        var updateData;
                        
                        function updateDelayed(data)
                        {
                            updateData = data;
                            if (!updateTimer) {
                                updateTimer = setTimeout(function ()
                                {
                                    updateTimer = null;
                                    progressPort.postMessage(updateData);
                                    
                                    if (updateData.percent >= 1) {
                                        progressPort.close();
                                        progressPort = null;
                                    }
                                }, 4);
                            }
                        }
                        
                        function fetchWasmWithProgress(url, onProgress, onError)
                        {
                            return fetch(url).then(function onFetch(response)
                            {
                                var startTime = Date.now();
                                
                                if (!response.ok) {
                                    throw new Error("HTTP " + response.status + ": " + response.statusText);
                                }
                                
                                var totalBytes = engineTotalBytes;
                                
                                var loadedBytes = 0;
                                var reader = response.body.getReader();
                                
                                var progressStream = new ReadableStream({
                                    start: function (controller)
                                    {
                                        function push()
                                        {
                                            reader.read().then(function onRead(result)
                                            {
                                                var done = result.done;
                                                var value = result.value;
                                                
                                                if (done) {
                                                    onProgress(startTime, totalBytes, totalBytes);
                                                    controller.close();
                                                    return;
                                                }
                                                loadedBytes += value.byteLength;
                                                onProgress(startTime, loadedBytes, totalBytes);
                                                controller.enqueue(value);
                                                push();
                                            }).catch(function onReadError(err)
                                            {
                                                controller.error(err);
                                                if (typeof onError === "function") {
                                                    onError(err);
                                                }
                                            });
                                        }
                                        push();
                                    }
                                });
                                
                                /// Preserve original headers (Wasm compilation is strict about content-type)
                                var headers = new Headers(response.headers);
                                
                                return new Response(progressStream, {
                                    status: response.status,
                                    statusText: response.statusText,
                                    headers: headers
                                });
                            });
                        }
                        
                        function createProgressHandler()
                        {
                            return function onProgress(startTime, loaded, total)
                            {
                                if (progressPort) {
                                    updateDelayed(calcProgressData(loaded, total, startTime));
                                }
                            };
                        }
                        
                        if (!isASMEngine) {
                            engine.instantiateWasm = function (info, receiveInstance)
                            {
                                var onProgress = createProgressHandler();
                                
                                return fetchWasmWithProgress(wasmPath, onProgress).then(function onFetch(response)
                                {
                                    /// Stream directly to WebAssembly
                                    return WebAssembly.instantiateStreaming(response, info);
                                }).then(function onInstantiate(result)
                                {
                                    /// Hand off to Emscripten
                                    receiveInstance(result.instance, result.module);
                                    return result.instance.exports;
                                }).catch(function onError(e)
                                {
                                    console.error("WASM streaming failed:", e);
                                    throw e;
                                });
                            };
                        }
                    }
                    
                    INIT_ENGINE()(engine).then(checkIfReady).catch(function (e)
                    {
                        /// Web Workers will not trigger the error event when errors occur in promises, so we need to create a new context and throw an error there.
                        setTimeout(function throwError()
                        {
                            throw e;
                        }, 1);
                    });
                }
                
                /// Make sure that this is only added once.
                if (!onmessage) {
                    onmessage = function (event)
                    {
                        /// For backwards compatibility, the engine can inform the frontend of the ability to output download progress.
                        if (event.data === "setoption name CanOutputEngineDownloadProgress") {
                            postMessage("info WillOutputEngineDownloadProgress");
                        } else if (event.data.progressPort) {
                            progressPort = event.data.progressPort;
                        } else {
                            if (engine.processCommand) {
                                engine.processCommand(event.data);
                            } else {
                                startUpQueue.push(event.data);
                            }
                            ///NOTE: We check this here, not just in engine.processCommand, because the engine might never finish loading.
                            if (event.data === "quit") {
                                try {
                                    self.close();
                                } catch (e) {}
                            }
                        }
                    };
                }
            }());
        }
    }());
} else {
    ///NOTE: If it's a normal browser, the client can use the engine without polluting the global scope.
    if (typeof document === "object" && document.currentScript) {
        document.currentScript._exports = INIT_ENGINE();
    } else {
        Stockfish = INIT_ENGINE();
    }
}
}());
