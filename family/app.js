(function(){
"use strict";
var CFG = window.FAMILY_CONFIG || {};
var LS = "familyKitchen.v1";
var app = document.getElementById("app");

/* ---------- helpers ---------- */
function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
function load(){try{return JSON.parse(localStorage.getItem(LS))||{};}catch(e){return {};}}
function save(d){try{localStorage.setItem(LS,JSON.stringify(d));}catch(e){}}
function uuid(){try{return crypto.randomUUID();}catch(e){return "d"+Date.now().toString(36)+Math.random().toString(36).slice(2,10);}}
function shuffle(a){a=a.slice();for(var i=a.length-1;i>0;i--){var j=Math.floor(Math.random()*(i+1));var t=a[i];a[i]=a[j];a[j]=t;}return a;}
function words(txt){return String(txt||"").toLowerCase().split(/[,;\n]+/).map(function(s){return s.trim();}).filter(Boolean);}

var store = load();
if(!store.device_id){store.device_id=uuid();save(store);}
var ans = store.answers || null;       // saved answers
var draft = null;                      // answers being edited
var view = ans ? "home" : "welcome";
var stepIdx = 0;
var recipes = [];                      // flat list built from manifest
var BUILD = "";
var loadErr = "";
var ui = {cat:"All", q:"", showHidden:false};

/* ---------- questions ---------- */
var FAV_CHIPS = ["Tacos","Steak","Chicken","Pork","Seafood","Burgers","Pizza","Soups & chili","Breakfast","Salads & veggies","Potatoes & sides","Comfort food","Desserts"];
var AVOID_CHIPS = ["Pork","Beef","Chicken","Seafood","Mushrooms","Onions","Spicy food","Cilantro","Cheese","Beans"];
var ALLERGY_CHIPS = ["Peanuts","Tree nuts","Dairy","Eggs","Gluten / wheat","Shellfish","Fish","Soy","Sesame","Vegetarian","Diabetic / low sugar"];
var WANT_CHIPS = [["ideas","Recipe ideas"],["plan","Weekly meal plan"],["grocery","Grocery list"],["help","Cooking help"]];

/* Title keyword guesses. The recipe list only has titles and categories, so this is a best guess. */
var FAV_KW = {
 "Tacos":["taco"],
 "Steak":["steak","rib eye","ribeye","flank","hanger","salisbury","carne asada","pot roast","beef"],
 "Chicken":["chicken"],
 "Pork":["pork","bacon","sausage","al pastor"],
 "Seafood":["shrimp","sushi"],
 "Burgers":["burger","kofta"],
 "Pizza":["pizza"],
 "Soups & chili":["soup","chili","stew"],
 "Breakfast":["breakfast","casserole"],
 "Salads & veggies":["salad","broccolini","carrots","corn","greek","caesar","portobello"],
 "Potatoes & sides":["potato","mac and cheese","rice","mashed"],
 "Comfort food":["pot roast","mac and cheese","chicken fried","mashed","salisbury","casserole","creamed corn","spaghetti","taco soup"],
 "Desserts":["cookie","cake","oreo"]
};
var FAV_CAT = {"Desserts":"Desserts","Soups & chili":"Soups & Chili","Potatoes & sides":"Sides","Salads & veggies":"Sides"};
var AVOID_KW = {
 "Pork":["pork","bacon","sausage","al pastor"],
 "Beef":["steak","rib eye","ribeye","flank","hanger","salisbury","carne asada","pot roast","beef","burger","kofta","taco"],
 "Chicken":["chicken"],
 "Seafood":["shrimp","sushi","fish","salmon"],
 "Mushrooms":["portobello","mushroom"],
 "Onions":["onion"],
 "Spicy food":["firecracker","chipotle","buffalo","chili","thai","pastor"],
 "Cilantro":["cilantro"],
 "Cheese":["cheese","mozzarella"],
 "Beans":["bean","taco soup"]
};
var ALLERGY_KW = {
 "Peanuts":["peanut","thai"],
 "Tree nuts":["almond","walnut","pecan","cashew"],
 "Dairy":["cheese","butter","cream","creamy","mozzarella","goat","mac and","caesar","mashed","gooey","oreo","cake"],
 "Eggs":["egg","casserole","cookie","cake","caesar","mayo","salad"],
 "Gluten / wheat":["pizza","dough","bread","cookie","cake","fried steak","cutlet","pasta","spaghetti","mac and","oreo","salisbury","taco","sushi","teriyaki","korean"],
 "Shellfish":["shrimp"],
 "Fish":["fish","salmon","sushi","caesar"],
 "Soy":["teriyaki","korean","ginger","asian","sushi","salisbury"],
 "Sesame":["korean","asian","sushi","thai","ginger"],
 "Vegetarian":["steak","chicken","pork","beef","bacon","sausage","shrimp","burger","kofta","rib eye","ribeye","pot roast","carne","pastor","salisbury","sushi","skewers"],
 "Diabetic / low sugar":["cookie","cake","oreo","honey","brown sugar","glazed","gooey","dr pepper","teriyaki","pineapple"]
};

var STEPS = [
 {key:"name", q:"What should we call you?", hint:"Just your first name is fine.", type:"text", ph:"Your name"},
 {key:"favorites", q:"What do you love to eat?", hint:"Tap any that sound good. Add your own below.", type:"chips", chips:FAV_CHIPS, other:"favorites_other", otherPh:"Anything else? (like meatloaf, enchiladas)"},
 {key:"avoid", q:"Anything you won't eat?", hint:"Tap what you'd rather skip. We'll tuck those recipes away.", type:"chips", chips:AVOID_CHIPS, other:"avoid_other", otherPh:"Anything else? (like olives, liver)"},
 {key:"allergies", q:"Any allergies or diet needs?", hint:"We'll put a warning on recipes that might not fit.", type:"chips", chips:ALLERGY_CHIPS, other:"allergies_other", otherPh:"Anything else we should know?"},
 {key:"wants", q:"What would you like from this app?", hint:"Pick any. You can change this anytime.", type:"wants"}
];

function blank(){return {name:"",favorites:[],favorites_other:"",avoid:[],avoid_other:"",allergies:[],allergies_other:"",wants:[]};}

/* ---------- recipes ---------- */
function buildRecipes(m){
  var out=[];
  Object.keys(m||{}).forEach(function(cat){
    (m[cat]||[]).forEach(function(r){
      if(!r||!r[0]||!r[1])return;
      out.push({title:String(r[0]),slug:String(r[1]),cat:cat,lc:String(r[0]).toLowerCase()});
    });
  });
  return out;
}
function hasAny(lc,list){for(var i=0;i<list.length;i++){if(lc.indexOf(list[i])>-1)return true;}return false;}
function analyze(r){
  var a=ans||blank(), res={fav:false,avoid:[],warn:[]};
  (a.favorites||[]).forEach(function(f){
    if(hasAny(r.lc,FAV_KW[f]||[])||FAV_CAT[f]===r.cat)res.fav=true;
  });
  words(a.favorites_other).forEach(function(w){if(w.length>2&&r.lc.indexOf(w)>-1)res.fav=true;});
  (a.avoid||[]).forEach(function(f){if(hasAny(r.lc,AVOID_KW[f]||[]))res.avoid.push(f.toLowerCase());});
  words(a.avoid_other).forEach(function(w){if(w.length>2&&r.lc.indexOf(w)>-1)res.avoid.push(w);});
  (a.allergies||[]).forEach(function(f){if(hasAny(r.lc,ALLERGY_KW[f]||[]))res.warn.push(f);});
  words(a.allergies_other).forEach(function(w){if(w.length>2&&r.lc.indexOf(w)>-1)res.warn.push(w);});
  if(res.avoid.length)res.fav=false;
  return res;
}
function visible(){ // recipes with analysis, honoring "hide" setting
  return recipes.map(function(r){return {r:r,a:analyze(r)};});
}
function pdfUrl(r){return "../recipes/"+encodeURIComponent(r.slug)+".pdf"+(BUILD?"?v="+encodeURIComponent(BUILD):"");}

function recipeCard(x){
  var b="";
  if(x.a.fav)b+='<span class="badge fav">&#9733; Matches your favorites</span>';
  if(x.a.warn.length)b+='<span class="badge warn">&#9888; May contain: '+esc(x.a.warn.join(", ").toLowerCase())+'</span>';
  if(x.a.avoid.length&&ui.showHidden)b+='<span class="badge warn">Has '+esc(x.a.avoid.join(", "))+'</span>';
  return '<a class="recipe'+(x.a.fav?' fav':'')+'" href="'+pdfUrl(x.r)+'" target="_blank" rel="noopener"><b>'+esc(x.r.title)+'</b><small>'+esc(x.r.cat)+'</small><div>'+b+'</div></a>';
}

/* ---------- sharing with Rick (insert-only) ---------- */
function payload(a){
  return {device_id:store.device_id,name:a.name||null,favorites:a.favorites||[],favorites_other:a.favorites_other||null,
    avoid:a.avoid||[],avoid_other:a.avoid_other||null,allergies:a.allergies||[],allergies_other:a.allergies_other||null,wants:a.wants||[]};
}
function sync(){
  if(!ans||!CFG.supabaseUrl||!CFG.supabaseKey)return Promise.resolve(false);
  var body=JSON.stringify(payload(ans));
  return fetch(CFG.supabaseUrl+"/rest/v1/"+CFG.table,{method:"POST",
    headers:{"apikey":CFG.supabaseKey,"Content-Type":"application/json","Prefer":"return=minimal"},body:body})
  .then(function(r){
    if(r.ok){store.synced=true;store.pending=false;save(store);return true;}
    store.pending=true;save(store);return false;
  }).catch(function(){store.pending=true;save(store);return false;});
}

/* ---------- screens ---------- */
function render(){
  if(view==="welcome")return welcome();
  if(view==="step")return step();
  if(view==="home")return home();
  if(view==="ideas")return ideas();
  if(view==="plan")return plan();
  if(view==="grocery")return grocery();
  if(view==="help")return help();
}
function welcome(){
  app.innerHTML='<div class="wrap"><div style="text-align:center;margin:40px 0 20px;font-size:3.2rem">&#127858;</div>'+
  '<h1 style="text-align:center">Welcome to the Family Kitchen</h1>'+
  '<p style="text-align:center;color:var(--soft)">Rick\u2019s recipe box, made for the family. Five quick questions so we can show you the good stuff. You can skip any of them.</p>'+
  '<button class="btn" id="go">Let\u2019s go</button></div>';
  document.getElementById("go").onclick=function(){draft=blank();stepIdx=0;view="step";render();};
}
function step(){
  var s=STEPS[stepIdx], n=STEPS.length, h="";
  h+='<div class="wrap"><div class="top"><button class="back" id="bk">'+(stepIdx===0?(ans?'&larr; Cancel':''):'&larr; Back')+'</button><span class="progress">Question '+(stepIdx+1)+' of '+n+'</span></div>';
  h+='<div class="bar"><i style="width:'+Math.round((stepIdx+1)/n*100)+'%"></i></div>';
  h+='<h1>'+esc(s.q)+'</h1><p class="hint">'+esc(s.hint)+'</p>';
  if(s.type==="text"){
    h+='<input type="text" id="t" value="'+esc(draft.name)+'" placeholder="'+esc(s.ph)+'" autocomplete="given-name" autocapitalize="words" maxlength="40">';
  }else if(s.type==="chips"){
    h+='<div class="chips">'+s.chips.map(function(c){return '<button type="button" class="chip'+(draft[s.key].indexOf(c)>-1?' on':'')+'" data-c="'+esc(c)+'">'+esc(c)+'</button>';}).join("")+'</div>';
    h+='<input type="text" id="o" value="'+esc(draft[s.other])+'" placeholder="'+esc(s.otherPh)+'" maxlength="200">';
  }else{
    h+='<div class="chips">'+WANT_CHIPS.map(function(c){return '<button type="button" class="chip'+(draft.wants.indexOf(c[0])>-1?' on':'')+'" data-c="'+c[0]+'">'+esc(c[1])+'</button>';}).join("")+'</div>';
  }
  var last=stepIdx===n-1;
  h+='<button class="btn" id="nx">'+(last?'All done':'Next')+'</button>';
  h+='<button class="btn ghost" id="sk">Skip this one</button></div>';
  app.innerHTML=h; window.scrollTo(0,0);
  var chips=app.querySelectorAll(".chip");
  Array.prototype.forEach.call(chips,function(el){el.onclick=function(){
    var k=s.type==="wants"?"wants":s.key, c=el.getAttribute("data-c"), i=draft[k].indexOf(c);
    if(i>-1)draft[k].splice(i,1);else draft[k].push(c);
    el.classList.toggle("on");
  };});
  function grab(){
    if(s.type==="text")draft.name=document.getElementById("t").value.trim();
    if(s.type==="chips")draft[s.other]=document.getElementById("o").value.trim();
  }
  function advance(){if(last)return finish();stepIdx++;render();}
  document.getElementById("nx").onclick=function(){grab();advance();};
  document.getElementById("sk").onclick=function(){advance();};
  document.getElementById("bk").onclick=function(){
    if(stepIdx===0){if(ans){view="home";render();}return;}
    grab();stepIdx--;render();
  };
  if(s.type==="text")document.getElementById("t").onkeydown=function(e){if(e.key==="Enter"){grab();advance();}};
}
function finish(){
  ans=draft;draft=null;store.answers=ans;store.updated=new Date().toISOString();store.pending=true;save(store);
  view="home";ui={cat:"All",q:"",showHidden:false};render();
  sync().then(function(){render();});
}
function toolList(){
  var all=WANT_CHIPS, w=(ans&&ans.wants)||[];
  var pick=all.filter(function(t){return w.indexOf(t[0])>-1;});
  return pick.length?pick:all;
}
var TOOL_ICON={ideas:"&#127922; Recipe ideas",plan:"&#128197; Weekly meal plan",grocery:"&#128722; Grocery list",help:"&#128293; Cooking help"};

function home(){
  var a=ans||blank(), nm=a.name||"friend";
  var all=visible();
  var hiddenCount=all.filter(function(x){return x.a.avoid.length;}).length;
  var cats=["All"];recipes.forEach(function(r){if(cats.indexOf(r.cat)<0)cats.push(r.cat);});
  var q=ui.q.toLowerCase().trim();
  var list=all.filter(function(x){
    if(ui.cat!=="All"&&x.r.cat!==ui.cat)return false;
    if(q&&x.r.lc.indexOf(q)<0)return false;
    if(x.a.avoid.length&&!ui.showHidden)return false;
    return true;
  });
  var favs=list.filter(function(x){return x.a.fav;});
  var rest=list.filter(function(x){return !x.a.fav;});
  var h='<div class="wrap">';
  h+='<div class="top"><span class="progress">&#127858; Family Kitchen</span><button class="btn small alt" id="edit">Edit my answers</button></div>';
  h+='<h1 class="hello">Hi, '+esc(nm)+'!</h1><p class="sub">What are we cooking?</p>';
  h+='<div class="tools">'+toolList().map(function(t){return '<button class="tool" data-t="'+t[0]+'">'+TOOL_ICON[t[0]]+'</button>';}).join("")+'</div>';
  if(loadErr){h+='<div class="note">'+esc(loadErr)+' <button class="btn small" id="retry">Try again</button></div>';}
  h+='<input type="text" class="search" id="q" placeholder="Search recipes" value="'+esc(ui.q)+'">';
  h+='<div class="tabs">'+cats.map(function(c){return '<button class="tab'+(c===ui.cat?' on':'')+'" data-cat="'+esc(c)+'">'+esc(c)+'</button>';}).join("")+'</div>';
  if(!recipes.length&&!loadErr)h+='<p class="hint">Loading recipes\u2026</p>';
  if(favs.length&&!q&&ui.cat==="All"){h+='<div class="sec">&#9733; Picked for you</div>'+favs.map(recipeCard).join("");}
  if(recipes.length){
    var showList=(q||ui.cat!=="All")?list:rest;
    h+='<div class="sec">'+(q||ui.cat!=="All"?esc(ui.cat==="All"?"Results":ui.cat):'All recipes')+' ('+showList.length+')</div>';
    h+=showList.map(recipeCard).join("")||'<p class="hint">Nothing here. Try a different search.</p>';
  }
  if(hiddenCount){
    h+='<button class="btn alt" id="hid">'+(ui.showHidden?'Hide the foods I skip again':'Show '+hiddenCount+' recipe'+(hiddenCount>1?'s':'')+' I tucked away')+'</button>';
  }
  h+='<div class="note">How matching works: recipes only have a title and category here, so favorites, skipped foods and allergy warnings are best guesses from the recipe name. A missing warning does not mean it is safe. If you have an allergy, always read the recipe card.</div>';
  h+='<div class="sync">'+(store.pending?'Saved on this phone. Couldn\u2019t reach Rick yet, will try again.':store.synced?'Your answers are shared with Rick &#10003;':'')+'</div>';
  h+='</div>';
  var keepY=window.scrollY;
  app.innerHTML=h;
  var qi=document.getElementById("q");
  qi.oninput=function(){ui.q=qi.value;var pos=qi.selectionStart;home();var n=document.getElementById("q");n.focus();try{n.setSelectionRange(pos,pos);}catch(e){}};
  Array.prototype.forEach.call(app.querySelectorAll(".tab"),function(b){b.onclick=function(){ui.cat=b.getAttribute("data-cat");home();};});
  Array.prototype.forEach.call(app.querySelectorAll(".tool"),function(b){b.onclick=function(){view=b.getAttribute("data-t");render();window.scrollTo(0,0);};});
  document.getElementById("edit").onclick=function(){draft=JSON.parse(JSON.stringify(ans||blank()));stepIdx=0;view="step";render();};
  var hb=document.getElementById("hid");if(hb)hb.onclick=function(){ui.showHidden=!ui.showHidden;home();};
  var rb=document.getElementById("retry");if(rb)rb.onclick=function(){fetchRecipes();};
  if(store.pending&&!home._tried){home._tried=true;sync().then(function(ok){if(ok&&view==="home")home();});}
  window.scrollTo(0,keepY);
}
function backBar(t){return '<div class="wrap"><button class="back" id="home">&larr; Back to recipes</button><h1>'+t+'</h1>';}
function bindHome(){document.getElementById("home").onclick=function(){view="home";render();window.scrollTo(0,0);};}

function pool(onlyDinner){
  return visible().filter(function(x){
    if(x.a.avoid.length)return false;
    if(onlyDinner&&x.r.cat!=="Mains"&&x.r.cat!=="Soups & Chili")return false;
    if(/dough|marinade/.test(x.r.lc))return false;
    return true;
  });
}
function ideas(){
  var p=pool(false).filter(function(x){return x.r.cat!=="Sauces & Dressings";});
  var fav=shuffle(p.filter(function(x){return x.a.fav;})), other=shuffle(p.filter(function(x){return !x.a.fav;}));
  var pick=fav.concat(other).slice(0,3);
  var h=backBar("&#127922; Recipe ideas")+'<p class="hint">Three ideas, leaning toward what you love.</p>'+pick.map(recipeCard).join("")+'<button class="btn" id="again">Give me different ideas</button></div>';
  app.innerHTML=h;bindHome();document.getElementById("again").onclick=function(){ideas();};
}
var DAYS=["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
function newPlan(){
  var p=pool(true), fav=shuffle(p.filter(function(x){return x.a.fav;})), other=shuffle(p.filter(function(x){return !x.a.fav;}));
  var seq=fav.concat(other).slice(0,7).map(function(x){return x.r.slug;});
  store.plan=seq;save(store);
}
function plan(){
  if(!store.plan)newPlan();
  var by={};recipes.forEach(function(r){by[r.slug]=r;});
  var items=store.plan.filter(function(s){return by[s];});
  var h=backBar("&#128197; This week\u2019s dinners")+'<p class="hint">Tap a dinner to open the recipe. Tap \u201cSwap\u201d for a different one.</p>';
  h+=items.map(function(s,i){var r=by[s];
    return '<div class="card"><div class="progress">'+DAYS[i]+'</div><a href="'+pdfUrl(r)+'" target="_blank" rel="noopener" style="color:var(--ink);text-decoration:none"><b>'+esc(r.title)+'</b></a><div><button class="btn small alt" data-i="'+i+'" style="margin-top:8px">Swap</button></div></div>';}).join("");
  h+='<button class="btn" id="np">Make a whole new week</button></div>';
  app.innerHTML=h;bindHome();
  document.getElementById("np").onclick=function(){newPlan();plan();};
  Array.prototype.forEach.call(app.querySelectorAll("[data-i]"),function(b){b.onclick=function(){
    var i=+b.getAttribute("data-i"), used=store.plan;
    var c=shuffle(pool(true).filter(function(x){return used.indexOf(x.r.slug)<0;}));
    var f=c.filter(function(x){return x.a.fav;});
    var n=(f[0]||c[0]);if(n){store.plan[i]=n.r.slug;save(store);}
    plan();
  };});
}
function grocery(){
  var g=store.grocery||[];
  var h=backBar("&#128722; Grocery list")+'<p class="hint">Type what you need. Tap to check it off. It stays on this phone.</p>';
  h+='<div class="row"><input type="text" id="gi" placeholder="Add an item" style="margin-top:14px" maxlength="80"><button class="btn small" id="ga" style="margin-top:14px;min-height:56px">Add</button></div>';
  h+='<ul class="list" style="margin-top:10px">'+g.map(function(it,i){return '<li class="'+(it.d?'done':'')+'"><input type="checkbox" data-k="'+i+'" '+(it.d?'checked':'')+'><span>'+esc(it.t)+'</span><button class="x" data-r="'+i+'" aria-label="Remove">&times;</button></li>';}).join("")+'</ul>';
  if(!g.length)h+='<p class="hint">Nothing on the list yet.</p>';
  if(g.some(function(i){return i.d;}))h+='<button class="btn alt" id="clr">Clear checked items</button>';
  h+='</div>';
  app.innerHTML=h;bindHome();
  function add(){var v=document.getElementById("gi").value.trim();if(!v)return;g.push({t:v,d:false});store.grocery=g;save(store);grocery();document.getElementById("gi").focus();}
  document.getElementById("ga").onclick=add;
  document.getElementById("gi").onkeydown=function(e){if(e.key==="Enter")add();};
  Array.prototype.forEach.call(app.querySelectorAll("[data-k]"),function(c){c.onchange=function(){g[+c.getAttribute("data-k")].d=c.checked;store.grocery=g;save(store);grocery();};});
  Array.prototype.forEach.call(app.querySelectorAll("[data-r]"),function(c){c.onclick=function(){g.splice(+c.getAttribute("data-r"),1);store.grocery=g;save(store);grocery();};});
  var cl=document.getElementById("clr");if(cl)cl.onclick=function(){store.grocery=g.filter(function(i){return !i.d;});save(store);grocery();};
}
var timer={t:null,left:0};
function fmt(s){var m=Math.floor(s/60),x=s%60;return m+":"+(x<10?"0":"")+x;}
function help(){
  var h=backBar("&#128293; Cooking help");
  h+='<div class="card"><h2>Kitchen timer</h2><div class="timer" id="tm">'+fmt(timer.left)+'</div><div class="chips" style="justify-content:center">'+[5,10,15,20,30].map(function(m){return '<button class="chip" data-m="'+m+'">'+m+' min</button>';}).join("")+'<button class="chip" id="ts">Stop</button></div></div>';
  h+='<div class="card"><h2>Safe cooking temperatures</h2><table><tr><td>Chicken &amp; turkey</td><td><b>165&deg;F</b></td></tr><tr><td>Ground beef &amp; pork</td><td><b>160&deg;F</b></td></tr><tr><td>Steak, chops, roasts</td><td><b>145&deg;F</b> then rest 3 min</td></tr><tr><td>Fish &amp; shrimp</td><td><b>145&deg;F</b></td></tr><tr><td>Leftovers</td><td><b>165&deg;F</b></td></tr></table></div>';
  h+='<div class="card"><h2>Handy swaps</h2><table><tr><td>3 tsp</td><td>1 Tbsp</td></tr><tr><td>4 Tbsp</td><td>1/4 cup</td></tr><tr><td>1 cup</td><td>16 Tbsp</td></tr><tr><td>1 stick butter</td><td>8 Tbsp</td></tr><tr><td>1 lb</td><td>16 oz</td></tr></table></div></div>';
  app.innerHTML=h;bindHome();
  Array.prototype.forEach.call(app.querySelectorAll("[data-m]"),function(b){b.onclick=function(){
    clearInterval(timer.t);timer.left=+b.getAttribute("data-m")*60;
    timer.t=setInterval(function(){timer.left--;var e=document.getElementById("tm");if(e)e.textContent=fmt(Math.max(timer.left,0));
      if(timer.left<=0){clearInterval(timer.t);try{navigator.vibrate&&navigator.vibrate([300,150,300]);}catch(x){}alert("Timer done!");}},1000);
    help();};});
  document.getElementById("ts").onclick=function(){clearInterval(timer.t);timer.left=0;help();};
}

/* ---------- boot ---------- */
function fetchRecipes(){
  loadErr="";
  fetch("../build.txt?t="+Date.now(),{cache:"no-store"}).then(function(r){return r.ok?r.text():"";}).catch(function(){return "";})
  .then(function(b){
    BUILD=String(b||"").trim().slice(0,40);
    return fetch("../recipes/manifest.json?v="+encodeURIComponent(BUILD||Date.now()),{cache:"no-store"});
  })
  .then(function(r){if(!r.ok)throw new Error("bad");return r.json();})
  .then(function(m){recipes=buildRecipes(m);if(!recipes.length)loadErr="The recipe list is empty right now.";if(view==="home"||view==="plan"||view==="ideas")render();})
  .catch(function(){loadErr="Couldn\u2019t load the recipes. Check your connection.";if(view==="home")render();});
}
render();
fetchRecipes();
})();
