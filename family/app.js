/* Family Kitchen v2: a personal kitchen app for each family member.
   Everything personal lives in this phone's localStorage. Answers are also sent (insert-only) to Rick's Supabase table. */
(function(){
"use strict";
var VERSION="2.1";
var CFG=window.FAMILY_CONFIG||{};
var LS="familyKitchen.v2", LS1="familyKitchen.v1";
var app=document.getElementById("app");
var BASE_URL=location.href.split("?")[0].split("#")[0];

/* ---------- helpers ---------- */
function $(id){return document.getElementById(id);}
function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
function jget(k){try{return JSON.parse(localStorage.getItem(k));}catch(e){return null;}}
function jset(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}}
function uuid(){try{return crypto.randomUUID();}catch(e){return "d"+Date.now().toString(36)+Math.random().toString(36).slice(2,10);}}
function shuffle(a){a=a.slice();for(var i=a.length-1;i>0;i--){var j=Math.floor(Math.random()*(i+1));var t=a[i];a[i]=a[j];a[j]=t;}return a;}
function words(t){return String(t||"").toLowerCase().split(/[,;\n]+/).map(function(s){return s.trim();}).filter(function(s){return s.length>2;});}
function each(sel,fn){Array.prototype.forEach.call(app.querySelectorAll(sel),fn);}
function pad(n){return (n<10?"0":"")+n;}
function toast(msg){var t=$("toast");t.textContent=msg;t.className="show";clearTimeout(toast._t);toast._t=setTimeout(function(){t.className="";},1800);}
function getJSON(url){return fetch(url,{cache:"no-store"}).then(function(r){if(!r.ok)throw new Error(r.status);return r.json();});}
function cap(s){s=String(s||"");return s.charAt(0).toUpperCase()+s.slice(1);}

/* ---------- themes ---------- */
var THEMES=[
 {id:"terracotta",label:"Terracotta",accent:"#b8431a",accent2:"#e9a23b",bg:"#fff6e8",tint:"#fde9d9",line:"#ecd9c0"},
 {id:"sage",label:"Sage Garden",accent:"#4f7a5a",accent2:"#a9c48f",bg:"#f4f7f0",tint:"#e2ecdc",line:"#d6e1cf"},
 {id:"ocean",label:"Ocean Blue",accent:"#1f6f9f",accent2:"#7cc0e3",bg:"#f1f7fb",tint:"#dcecf6",line:"#cfe0ec"},
 {id:"plum",label:"Plum",accent:"#7b3f7a",accent2:"#d39ad1",bg:"#faf3f9",tint:"#f1e0ef",line:"#e6d3e4"},
 {id:"sunflower",label:"Sunflower",accent:"#b07800",accent2:"#f2c94c",bg:"#fffaeb",tint:"#fdf0c6",line:"#f0e2b3"},
 {id:"cranberry",label:"Cranberry",accent:"#a3203a",accent2:"#f08a9b",bg:"#fff4f5",tint:"#fbdfe4",line:"#f0d0d6"},
 {id:"teal",label:"Lagoon Teal",accent:"#127a74",accent2:"#6fd0c6",bg:"#effaf8",tint:"#d4f0ec",line:"#c9e6e2"},
 {id:"slate",label:"Midnight Slate",accent:"#3f4f63",accent2:"#9fb3c8",bg:"#f3f5f8",tint:"#e1e7ee",line:"#d5dce5"}
];
function themeOf(id){for(var i=0;i<THEMES.length;i++)if(THEMES[i].id===id)return THEMES[i];return THEMES[0];}

/* ---------- questions ---------- */
var FAV_CHIPS=["Tacos","Steak","Chicken","Pork","Seafood","Burgers","Pizza","Soups & chili","Breakfast","Salads & veggies","Potatoes & sides","Comfort food","Desserts"];
var AVOID_CHIPS=["Pork","Beef","Chicken","Seafood","Mushrooms","Onions","Spicy food","Cilantro","Cheese","Beans"];
var ALLERGY_CHIPS=["Peanuts","Tree nuts","Dairy","Eggs","Gluten / wheat","Shellfish","Fish","Soy","Sesame","Vegetarian","Diabetic / low sugar"];
var MUSIC_CHIPS=["Country","Classic rock","80s","90s & 2000s hits","Today's pop","Christmas","Gospel & worship","Oldies","R&B & soul","Hip hop","Tejano","Jazz","Yacht rock","Kids songs"];
var CARD_LIST=[["clock","Clock & greeting"],["weather","Weather"],["timers","Kitchen timers"],["music","Music"],["tv","On TV tonight"],["games","Mavs & Cowboys games"],["countdowns","Countdowns"],["news","Headlines"]];

var STEPS={
 name:{q:"What should we call you?",hint:"This becomes the name of your app.",type:"text"},
 theme:{q:"Pick your colors",hint:"Your app and its Home Screen icon will use these.",type:"theme"},
 favorites:{q:"What do you love to eat?",hint:"Tap any that sound good. Add your own below.",type:"chips",chips:FAV_CHIPS,other:"favorites_other",ph:"Anything else? (like meatloaf, enchiladas)"},
 avoid:{q:"Anything you won't eat?",hint:"We'll tuck those recipes away (we check the real ingredients).",type:"chips",chips:AVOID_CHIPS,other:"avoid_other",ph:"Anything else? (like olives, liver)"},
 allergies:{q:"Any allergies or diet needs?",hint:"We'll warn you and show which ingredient is the problem.",type:"chips",chips:ALLERGY_CHIPS,other:"allergies_other",ph:"Anything else we should know?"},
 city:{q:"Where do you live?",hint:"For your weather. A city or ZIP code. Skip to use San Angelo, TX.",type:"place"},
 music:{q:"What music do you like?",hint:"We'll put matching stations on your music card. Optional.",type:"chips",chips:MUSIC_CHIPS,other:"music_other",ph:"Favorite artist or band? (like George Strait)"},
 music_app:{q:"Which music app do you use?",hint:"Tapping a station on your music card will open this app. You can change it later in Settings.",type:"music_app"}
};
var FIRST_RUN=["name","theme","favorites","avoid","allergies","city","music","music_app"];

/* ---------- state ---------- */
var DEFAULT_PLACE={label:"San Angelo, TX",lat:31.4638,lon:-100.4370};
function blankProfile(){var c={};CARD_LIST.forEach(function(x){c[x[0]]=true;});
  return {name:"",theme:"terracotta",favorites:[],favorites_other:"",avoid:[],avoid_other:"",allergies:[],allergies_other:"",music:[],music_other:"",music_app:"pandora",city:"",place:null,wants:[],cards:c};}
var S=jget(LS)||{};
if(!S.device_id){
  var v1=jget(LS1);
  S.device_id=(v1&&v1.device_id)||uuid();
  if(v1&&v1.answers){var p=blankProfile();Object.keys(v1.answers).forEach(function(k){p[k]=v1.answers[k];});S.profile=p;S.v1import=true;}
  if(v1&&v1.grocery){S.grocery=v1.grocery.map(function(g){return {name:g.t,d:!!g.d,lines:[],recipes:[],manual:true};});}
}
S.hearts=S.hearts||[];S.grocery=S.grocery||[];S.timers=S.timers||[{rem:0,end:0,run:false,label:"Timer 1"},{rem:0,end:0,run:false,label:"Timer 2"}];
/* Restore a profile carried in the URL (iPhone Home Screen apps keep their own storage). */
(function(){
  var m=location.search.match(/[?&]me=([^&]+)/);
  var standalone=(window.navigator.standalone===true)||(window.matchMedia&&matchMedia("(display-mode: standalone)").matches);
  /* Only in an installed Home Screen app, so a link copied from Safari never hands someone else's setup to a new person. */
  if(m&&standalone&&!S.profile){try{var o=JSON.parse(decodeURIComponent(escape(atob(decodeURIComponent(m[1]).replace(/-/g,"+").replace(/_/g,"/")))));
    var p=blankProfile();Object.keys(o).forEach(function(k){if(k in p)p[k]=o[k];});S.profile=p;S.restored=true;}catch(e){}}
})();
function save(){jset(LS,S);}
save();
var P=S.profile||null;
var view=P?"home":"welcome";
var flow=null;            // {keys, i, draft, done}
var recipes=[], BUILD="", ING={}, loadErr="";
var ui={cat:"All",q:"",showHidden:false,recipe:null,from:"home"};
var dataCache={};

/* ---------- identity: name, colors, icon, manifest ---------- */
function appName(){var n=(P&&P.name||"").trim();return n?n+"\u2019s Kitchen":"Family Kitchen";}
function shortName(){var n=(P&&P.name||"").trim();return n?(n.length>8?n.slice(0,8):n)+"\u2019s Kitchen":"Kitchen";}
function applyTheme(t){
  var r=document.documentElement.style;
  r.setProperty("--accent",t.accent);r.setProperty("--accent2",t.accent2);r.setProperty("--bg",t.bg);r.setProperty("--tint",t.tint);r.setProperty("--line",t.line);
  $("meta-theme").setAttribute("content",t.accent);
}
function makeIcon(size,t,initial){
  var c=document.createElement("canvas");c.width=c.height=size;var g=c.getContext("2d");
  var grd=g.createLinearGradient(0,0,size,size);grd.addColorStop(0,t.accent);grd.addColorStop(1,shade(t.accent,-28));
  g.fillStyle=grd;g.fillRect(0,0,size,size);
  // little pot + steam at the bottom
  g.fillStyle="rgba(255,255,255,.22)";g.beginPath();g.arc(size/2,size*0.80,size*0.30,Math.PI,0);g.fill();
  g.fillStyle="#fff";g.textAlign="center";g.textBaseline="middle";
  g.font="bold "+Math.round(size*0.52)+"px Georgia, 'Times New Roman', serif";
  g.fillText(initial,size/2,size*0.47);
  g.fillStyle=t.accent2;g.fillRect(size*0.30,size*0.80,size*0.40,size*0.035);
  return c.toDataURL("image/png");
}
function shade(hex,amt){var n=parseInt(hex.slice(1),16),r=(n>>16)+amt,g=((n>>8)&255)+amt,b=(n&255)+amt;
  function cl(x){return Math.max(0,Math.min(255,x));}return "#"+((1<<24)+(cl(r)<<16)+(cl(g)<<8)+cl(b)).toString(16).slice(1);}
function profileToken(){
  if(!P)return "";var o={};["name","theme","favorites","favorites_other","avoid","avoid_other","allergies","allergies_other","music","music_other","music_app","city","place","cards"].forEach(function(k){o[k]=P[k];});
  return btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
}
var lastManifestUrl=null, ICON180="";
function applyIdentity(){
  var t=themeOf(P&&P.theme), nm=appName(), init=((P&&P.name)||"K").trim().charAt(0).toUpperCase()||"K";
  applyTheme(t);
  document.title=nm;
  $("meta-app-title").setAttribute("content",nm);
  ICON180=makeIcon(180,t,init);
  $("link-touch").setAttribute("href",ICON180);
  $("link-icon").setAttribute("href",makeIcon(64,t,init));
  var start=BASE_URL+(P?"?me="+profileToken():"");
  var man={name:nm,short_name:shortName(),start_url:start,scope:BASE_URL,display:"standalone",background_color:t.bg,theme_color:t.accent,
    icons:[{src:makeIcon(192,t,init),sizes:"192x192",type:"image/png"},{src:makeIcon(512,t,init),sizes:"512x512",type:"image/png",purpose:"any maskable"}]};
  try{
    var url=URL.createObjectURL(new Blob([JSON.stringify(man)],{type:"application/manifest+json"}));
    $("link-manifest").setAttribute("href",url);
    if(lastManifestUrl)URL.revokeObjectURL(lastManifestUrl);lastManifestUrl=url;
  }catch(e){}
  // Keep the profile in the address bar so Add to Home Screen on iPhone carries it into the installed app.
  if(P&&history.replaceState){try{history.replaceState(null,"",start);}catch(e){}}
}

/* ---------- recipe data & matching ---------- */
var FAV_KW={"Tacos":["taco"],"Steak":["steak","rib eye","rib-eye","ribeye","flank","hanger","salisbury","carne asada","pot roast","beef"],"Chicken":["chicken"],
 "Pork":["pork","bacon","sausage","al pastor"],"Seafood":["shrimp","sushi"],"Burgers":["burger","kofta"],"Pizza":["pizza"],"Soups & chili":["soup","chili","stew"],
 "Breakfast":["breakfast","casserole"],"Salads & veggies":["salad","broccolini","carrots","corn","greek","caesar","portobello"],"Potatoes & sides":["potato","mac and cheese","rice","mashed"],
 "Comfort food":["pot roast","mac and cheese","chicken fried","mashed","salisbury","casserole","creamed corn","spaghetti","taco soup"],"Desserts":["cookie","cake","oreo"]};
var FAV_CAT={"Desserts":"Desserts","Soups & chili":"Soups & Chili","Potatoes & sides":"Sides","Salads & veggies":"Sides"};
/* Ingredient rules: [regex, phrases removed first so they don't false-match] */
function R(re,ex){return {re:new RegExp(re,"i"),ex:ex||[]};}
var AVOID_RULES={
 "Pork":R("\\b(pork|bacon|sausage|ham|chorizo|prosciutto|pancetta)\\b"),
 "Beef":R("\\b(beef|steaks?|rib-?eyes?|sirloin|flank|hanger|brisket|chuck|bottom round|ground round)\\b",["steak seasoning","steak sauce"]),
 "Chicken":R("\\bchicken\\b"),
 "Seafood":R("\\b(shrimp|fish|salmon|tuna|crab|lobster|anchov(y|ies)|scallops?|clams?|oysters?)\\b"),
 "Mushrooms":R("\\b(mushrooms?|portobellos?|cremini|shiitake)\\b"),
 "Onions":R("\\b(onions?|scallions?|shallots?|leeks?|chives)\\b"),
 "Spicy food":R("\\b(jalape[nñ]os?|chipotles?|cayenne|sriracha|serranos?|habaneros?|red pepper flakes|hot sauce|redhot|rotel|chil(e|i)s?( powder)?|buffalo)\\b",["chili stew"]),
 "Cilantro":R("\\bcilantro\\b"),
 "Cheese":R("\\b(cheese|cheddar|parmesan|mozzarella|feta|queso|velveeta|cotija|ricotta|goat cheese)\\b"),
 "Beans":R("\\b(beans?|chickpeas?|garbanzo|lentils?)\\b")
};
var ALLERGY_RULES={
 "Peanuts":R("\\bpeanuts?\\b"),
 "Tree nuts":R("\\b(almonds?|walnuts?|pecans?|cashews?|pistachios?|hazelnuts?|macadamia|nuts)\\b",["coconut","doughnut","almond bark"]),
 "Dairy":R("\\b(milk|butter|buttermilk|cheese|cheddar|parmesan|mozzarella|feta|queso|cream|yogurt|sour cream|half-and-half|ghee|ranch)\\b",["peanut butter","butternut","cream of tartar","coconut milk","almond milk","bacon jam"]),
 "Eggs":R("\\b(eggs?|egg yolks?|mayonnaise|mayo)\\b",["eggplant"]),
 "Gluten / wheat":R("\\b(flour|breads?|breadcrumbs?|panko|pasta|spaghetti|macaroni|noodles?|buns?|ciabatta|croutons?|crackers?|soy sauce|teriyaki|beer|cookies?|oreos?|cake mix|pizza dough|tortillas?|couscous|barley|worcestershire)\\b",["corn tortilla","tapioca flour","almond flour","coconut flour","rice flour","corn flour","gluten-free","coconut aminos"]),
 "Shellfish":R("\\b(shrimp|crab|lobster|scallops?|clams?|mussels?|oysters?|oyster sauce)\\b"),
 "Fish":R("\\b(fish|salmon|tuna|cod|tilapia|anchov(y|ies)|fish sauce|worcestershire)\\b"),
 "Soy":R("\\b(soy|soy sauce|tofu|edamame|miso|teriyaki|tamari)\\b"),
 "Sesame":R("\\b(sesame|tahini)\\b"),
 "Vegetarian":R("\\b(beef|steaks?|rib-?eyes?|chicken|pork|bacon|sausage|ham|turkey|shrimp|fish|salmon|anchov(y|ies)|lamb|chorizo|flank|hanger|brisket|chuck|bottom round|gelatin)\\b",["steak seasoning"]),
 "Diabetic / low sugar":R("\\b(sugar|honey|syrup|molasses|cake mix|oreos?|cookies?|dr\\.? pepper|jam|sweetened condensed|marshmallows?|confectioner'?s)\\b",["sugar-free","sugar free"])
};
function ingOf(r){var x=ING[r.slug];return x&&x.ingredients?x.ingredients:[];}
function hit(rule,line){var l=" "+String(line).toLowerCase()+" ";rule.ex.forEach(function(e){l=l.split(e).join(" ");});return rule.re.test(l);}
function analyze(r){
  var a=P||blankProfile(), res={fav:false,avoid:[],warn:[],lines:{}}, ings=ingOf(r), src=ings.length?ings:[r.title];
  (a.favorites||[]).forEach(function(f){var kw=FAV_KW[f]||[];for(var i=0;i<kw.length;i++)if(r.lc.indexOf(kw[i])>-1)res.fav=true;if(FAV_CAT[f]===r.cat)res.fav=true;});
  words(a.favorites_other).forEach(function(w){if(r.lc.indexOf(w)>-1||ings.some(function(l){return l.toLowerCase().indexOf(w)>-1;}))res.fav=true;});
  function check(list,rules,other,out){
    (list||[]).forEach(function(f){var rule=rules[f];if(!rule)return;src.forEach(function(l,i){if(hit(rule,l)){if(out.indexOf(f)<0)out.push(f);res.lines[i]=true;}});});
    words(other).forEach(function(w){src.forEach(function(l,i){if(l.toLowerCase().indexOf(w)>-1){if(out.indexOf(w)<0)out.push(w);res.lines[i]=true;}});});
  }
  check(a.avoid,AVOID_RULES,a.avoid_other,res.avoid);
  check(a.allergies,ALLERGY_RULES,a.allergies_other,res.warn);
  if(res.avoid.length)res.fav=false;
  res.fromIngredients=!!ings.length;
  return res;
}
function pdfUrl(r){return "../recipes/"+encodeURIComponent(r.slug)+".pdf"+(BUILD?"?v="+encodeURIComponent(BUILD):"");}
function isHeart(slug){return S.hearts.indexOf(slug)>-1;}
function toggleHeart(slug){var i=S.hearts.indexOf(slug);if(i>-1){S.hearts.splice(i,1);toast("Removed from My Favorites");}else{S.hearts.unshift(slug);toast("\u2665 Saved to My Favorites");}save();}
function bySlug(s){for(var i=0;i<recipes.length;i++)if(recipes[i].slug===s)return recipes[i];return null;}

function recipeRow(r,a){
  a=a||analyze(r);var b="";
  if(a.fav)b+='<span class="badge fav">&#9733; Your kind of food</span>';
  if(a.warn.length)b+='<span class="badge warn">&#9888; '+esc(a.warn.join(", ").toLowerCase())+'</span>';
  if(a.avoid.length)b+='<span class="badge warn">Has '+esc(a.avoid.join(", ").toLowerCase())+'</span>';
  var h=isHeart(r.slug);
  return '<div class="recipe'+(a.fav?' fav':'')+'" data-open="'+esc(r.slug)+'"><div class="rt"><b>'+esc(r.title)+'</b><small>'+esc(r.cat)+'</small><div>'+b+'</div></div>'+
    '<button class="heart'+(h?' on':'')+'" data-heart="'+esc(r.slug)+'" aria-label="'+(h?'Remove from':'Add to')+' favorites">'+(h?'&#9829;':'&#9825;')+'</button></div>';
}
function bindRows(rerender){
  each("[data-heart]",function(b){b.onclick=function(e){e.stopPropagation();toggleHeart(b.getAttribute("data-heart"));rerender();};});
  each("[data-open]",function(d){d.onclick=function(){ui.recipe=d.getAttribute("data-open");ui.from=view;go("recipe");};});
}

/* ---------- grocery ---------- */
var UNITS="cups?|c\\.|tablespoons?|tbsps?\\.?|teaspoons?|tsps?\\.?|pounds?|lbs?\\.?|ounces?|oz\\.?|cans?|large|medium|small|pkgs?\\.?|packages?|bottles?|bricks?|cloves?|sprigs?|pinch(es)?|splash(es)?|sprays?|bunch(es)?|heads?|sticks?|jars?|box(es)?|bags?|slices?|whole|dash(es)?|handful|packets?|envelopes?";
function groceryKey(line,display){
  var s=String(line).toLowerCase();
  s=s.replace(/\([^)]*\)/g," ").replace(/^juice of/,"").split(",")[0];
  s=s.replace(/\b(about|one|two|three|four|plus|optional:?)\b/g," ");
  s=s.replace(/[\d\u00bc-\u00be\u2150-\u215e\/.\u2013-]+/g," ");
  s=s.replace(new RegExp("\\b("+UNITS+")(?=\\s|$)","g")," ");
  s=s.replace(/\b(of|fresh|freshly|to taste|for serving|for garnish|to garnish|as needed|for dusting|chopped|minced|diced|sliced|softened|crushed|undrained|drained|peeled)\b/g," ");
  s=s.replace(/\s+/g," ").trim();
  s=s.replace(/\b(mix|seasonings?)$/,function(m){return m.indexOf("season")===0?"seasoning":"";}).trim();
  if(display)return s;
  s=s.replace(/(tomato|potato)es$/,"$1").replace(/([^s])s$/,"$1");
  return s;
}
function addToGrocery(r){
  var ings=ingOf(r);if(!ings.length){toast("No ingredient list for this one yet");return;}
  var added=0,merged=0;
  ings.forEach(function(line){
    var key=groceryKey(line);if(!key)key=line.toLowerCase();
    var ex=null;for(var i=0;i<S.grocery.length;i++){if(!S.grocery[i].d&&S.grocery[i].key===key){ex=S.grocery[i];break;}}
    if(ex){if(ex.lines.indexOf(line)<0||ex.recipes.indexOf(r.title)<0){ex.lines.push(line);}if(ex.recipes.indexOf(r.title)<0)ex.recipes.push(r.title);merged++;}
    else{S.grocery.push({key:key,name:cap(groceryKey(line,true)||key),lines:[line],recipes:[r.title],d:false});added++;}
  });
  save();toast("Added "+ings.length+" items"+(merged?" ("+merged+" merged)":""));
}
function groceryText(){
  var open=S.grocery.filter(function(g){return !g.d;});
  return appName()+" grocery list\n"+open.map(function(g){return "\u2022 "+(g.lines.length>1?g.name+" ("+g.lines.join(" + ")+")":(g.lines[0]||g.name));}).join("\n");
}
function shareList(){
  var txt=groceryText();
  if(navigator.share){navigator.share({title:appName()+" grocery list",text:txt}).catch(function(){});return;}
  copyText(txt);
}
function copyText(txt){
  function fallback(){var ta=document.createElement("textarea");ta.value=txt;ta.style.position="fixed";ta.style.opacity="0";document.body.appendChild(ta);ta.select();try{document.execCommand("copy");toast("Copied!");}catch(e){toast("Couldn't copy");}document.body.removeChild(ta);}
  if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(txt).then(function(){toast("Copied!");},fallback);}else fallback();
}

/* ---------- sharing answers with Rick (insert-only) ---------- */
function payload(){
  var a=P||blankProfile();var cards=Object.keys(a.cards||{}).filter(function(k){return a.cards[k];});
  return {device_id:S.device_id,name:a.name||null,favorites:a.favorites||[],favorites_other:a.favorites_other||null,avoid:a.avoid||[],avoid_other:a.avoid_other||null,
    allergies:a.allergies||[],allergies_other:a.allergies_other||null,wants:a.wants||[],theme:a.theme||null,city:(a.place&&a.place.label)||a.city||null,
    music:a.music||[],music_other:a.music_other||null,cards:cards,app_version:VERSION};
}
function sync(){
  if(!P||!CFG.supabaseUrl||!CFG.supabaseKey)return Promise.resolve(false);
  S.pending=true;save();
  return fetch(CFG.supabaseUrl+"/rest/v1/"+CFG.table,{method:"POST",headers:{"apikey":CFG.supabaseKey,"Content-Type":"application/json","Prefer":"return=minimal"},body:JSON.stringify(payload())})
   .then(function(r){S.pending=!r.ok;if(r.ok)S.synced=true;save();return r.ok;}).catch(function(){return false;});
}

/* ---------- navigation ---------- */
function go(v){view=v;render();window.scrollTo(0,0);}
function render(){
  stopClock();
  if(view==="welcome")return welcome();
  if(view==="flow")return step();
  if(view==="home")return home();
  if(view==="recipes")return recipeList();
  if(view==="recipe")return recipeView();
  if(view==="grocery")return grocery();
  if(view==="settings")return settings();
}
function nav(active){
  var open=S.grocery.filter(function(g){return !g.d;}).length;
  var items=[["home","&#127968;","Home"],["recipes","&#128214;","Recipes"],["grocery","&#128722;","Grocery"],["settings","&#9881;&#65039;","Settings"]];
  return '<nav class="nav">'+items.map(function(x){return '<button data-nav="'+x[0]+'" class="'+(x[0]===active?'on':'')+'"><i>'+x[1]+'</i>'+x[2]+(x[0]==="grocery"&&open?'<span class="dot">'+open+'</span>':'')+'</button>';}).join("")+'</nav>';
}
function bindNav(){each("[data-nav]",function(b){b.onclick=function(){go(b.getAttribute("data-nav"));};});}
function header(){
  return '<div class="apphead"><img src="'+ICON180+'" alt=""><h1>'+esc(appName())+'</h1><button class="gear" data-nav="settings" aria-label="Settings">&#9881;&#65039;</button></div>';
}

/* ---------- first run ---------- */
function welcome(){
  app.innerHTML='<div class="wrap flow"><div style="text-align:center;margin:36px 0 16px;font-size:3.2rem">&#127858;</div>'+
   '<h1 style="text-align:center">Make your own kitchen app</h1>'+
   '<p style="text-align:center;color:var(--soft)">Rick\u2019s family recipes, set up just for you: your name, your colors, your favorite foods, your weather and music. A few quick taps, and you can skip any of them.</p>'+
   '<button class="btn" id="go">Let\u2019s make it</button></div>';
  $("go").onclick=function(){startFlow(FIRST_RUN,blankProfile(),function(d){P=d;S.profile=P;save();applyIdentity();sync();go("home");toast("Welcome to "+appName()+"!");});};
}
function startFlow(keys,draft,done){flow={keys:keys,i:0,draft:JSON.parse(JSON.stringify(draft)),done:done};go("flow");}
function step(){
  var f=flow,key=f.keys[f.i],s=STEPS[key],d=f.draft,n=f.keys.length,last=f.i===n-1,h="";
  if(key==="theme")applyTheme(themeOf(d.theme));
  h+='<div class="wrap flow"><div class="top"><button class="back" id="bk">'+(f.i===0?'&larr; Cancel':'&larr; Back')+'</button><span class="progress">'+(f.i+1)+' of '+n+'</span></div>';
  h+='<div class="bar"><i style="width:'+Math.round((f.i+1)/n*100)+'%"></i></div>';
  h+='<h1>'+esc(s.q)+'</h1><p class="hint">'+esc(s.hint)+'</p>';
  if(s.type==="text"){
    h+='<input type="text" id="t" value="'+esc(d.name)+'" placeholder="Your first name" autocomplete="given-name" autocapitalize="words" maxlength="24">';
    h+='<p class="hint" id="pv" style="margin-top:10px"></p>';
  }else if(s.type==="theme"){
    var ini=(d.name||"K").charAt(0).toUpperCase();
    h+='<div class="themes">'+THEMES.map(function(t){return '<button class="theme'+(t.id===d.theme?' on':'')+'" data-th="'+t.id+'"><span class="sw" style="background:linear-gradient(135deg,'+t.accent+','+shade(t.accent,-28)+')">'+esc(ini)+'</span><span>'+esc(t.label)+'<small><span style="color:'+t.accent2+'">&#9679;</span> '+t.accent+'</small></span></button>';}).join("")+'</div>';
  }else if(s.type==="chips"){
    h+='<div class="chips">'+s.chips.map(function(c){return '<button type="button" class="chip'+(d[key].indexOf(c)>-1?' on':'')+'" data-c="'+esc(c)+'">'+esc(c)+'</button>';}).join("")+'</div>';
    h+='<input type="text" id="o" value="'+esc(d[s.other])+'" placeholder="'+esc(s.ph)+'" maxlength="200">';
  }else if(s.type==="music_app"){
    h+=musicAppPicker(d.music_app||"pandora");
  }else if(s.type==="place"){
    h+='<input type="text" id="t" value="'+esc(d.city)+'" placeholder="City, state or ZIP (like Abilene, TX)" maxlength="80" autocapitalize="words">';
    h+='<p class="hint" id="pv" style="margin-top:10px">'+(d.place?'Now: '+esc(d.place.label):'')+'</p>';
  }
  h+='<button class="btn" id="nx">'+(last?'All done':'Next')+'</button><button class="btn ghost" id="sk">Skip this one</button></div>';
  app.innerHTML=h;
  if($("t")&&key==="name"){var upd=function(){$("pv").textContent=($("t").value.trim()||"Your")+"\u2019s Kitchen";};$("t").oninput=upd;upd();}
  each(".chip",function(el){el.onclick=function(){var c=el.getAttribute("data-c"),arr=d[key],i=arr.indexOf(c);if(i>-1)arr.splice(i,1);else arr.push(c);el.classList.toggle("on");};});
  each("[data-th]",function(el){el.onclick=function(){d.theme=el.getAttribute("data-th");step();};});
  each("[data-ma]",function(el){el.onclick=function(){d.music_app=el.getAttribute("data-ma");step();};});
  function grab(){if(s.type==="text")d.name=$("t").value.trim().slice(0,24);if(s.type==="chips")d[s.other]=$("o").value.trim();if(s.type==="place")d.city=$("t").value.trim();}
  function advance(){
    if(last){var dn=f.done;flow=null;dn(d);return;}
    f.i++;step();window.scrollTo(0,0);
  }
  $("nx").onclick=function(){grab();
    if(s.type==="place"&&d.city&&(!d.place||d.place.q!==d.city)){
      $("nx").textContent="Finding "+d.city+"\u2026";$("nx").disabled=true;
      geocode(d.city).then(function(pl){d.place=pl;toast("Weather set to "+pl.label);advance();})
       .catch(function(){d.place=null;$("nx").disabled=false;$("nx").textContent=last?"All done":"Next";$("pv").textContent="Couldn\u2019t find that place. Try \u201cCity, ST\u201d or a ZIP, or skip for San Angelo.";});
      return;}
    advance();};
  $("sk").onclick=function(){if(s.type==="place"){d.city="";d.place=null;}advance();};
  $("bk").onclick=function(){if(f.i===0){flow=null;if(P){applyTheme(themeOf(P.theme));go(ui.from==="settings"?"settings":"home");}else go("welcome");return;}grab();f.i--;step();};
  if($("t"))$("t").onkeydown=function(e){if(e.key==="Enter")$("nx").click();};
}
var STATES={AL:"Alabama",AK:"Alaska",AZ:"Arizona",AR:"Arkansas",CA:"California",CO:"Colorado",CT:"Connecticut",DE:"Delaware",FL:"Florida",GA:"Georgia",HI:"Hawaii",ID:"Idaho",IL:"Illinois",IN:"Indiana",IA:"Iowa",KS:"Kansas",KY:"Kentucky",LA:"Louisiana",ME:"Maine",MD:"Maryland",MA:"Massachusetts",MI:"Michigan",MN:"Minnesota",MS:"Mississippi",MO:"Missouri",MT:"Montana",NE:"Nebraska",NV:"Nevada",NH:"New Hampshire",NJ:"New Jersey",NM:"New Mexico",NY:"New York",NC:"North Carolina",ND:"North Dakota",OH:"Ohio",OK:"Oklahoma",OR:"Oregon",PA:"Pennsylvania",RI:"Rhode Island",SC:"South Carolina",SD:"South Dakota",TN:"Tennessee",TX:"Texas",UT:"Utah",VT:"Vermont",VA:"Virginia",WA:"Washington",WV:"West Virginia",WI:"Wisconsin",WY:"Wyoming",DC:"District of Columbia"};
function abbr(stateName){for(var k in STATES)if(STATES[k].toLowerCase()===String(stateName).toLowerCase())return k;return stateName;}
function geocode(q){
  q=String(q).trim();var zip=q.match(/^\d{5}$/);
  if(zip)return getJSON("https://api.zippopotam.us/us/"+zip[0]).then(function(j){var p=j.places[0];return {q:q,label:p["place name"]+", "+p["state abbreviation"],lat:+p.latitude,lon:+p.longitude};});
  var parts=q.split(","),city=parts[0].trim(),st=(parts[1]||"").trim();
  if(!st){var m=city.match(/^(.*)\s+([A-Za-z]{2})$/);if(m&&STATES[m[2].toUpperCase()]){city=m[1];st=m[2];}}
  var stFull=STATES[st.toUpperCase()]||st;
  return getJSON("https://geocoding-api.open-meteo.com/v1/search?count=10&language=en&countryCode=US&name="+encodeURIComponent(city)).then(function(j){
    var rs=(j&&j.results)||[];if(!rs.length)throw new Error("none");
    var pick=rs[0];if(stFull){for(var i=0;i<rs.length;i++)if(String(rs[i].admin1).toLowerCase()===stFull.toLowerCase()){pick=rs[i];break;}}
    return {q:q,label:pick.name+", "+abbr(pick.admin1),lat:pick.latitude,lon:pick.longitude};
  }).catch(function(e){
    var sa=abbr(stFull);if(!sa||sa.length!==2)throw e;
    return getJSON("https://api.zippopotam.us/us/"+sa.toLowerCase()+"/"+encodeURIComponent(city.toLowerCase())).then(function(j){
      var ps=j.places||[];if(!ps.length)throw e;var la=0,lo=0;ps.forEach(function(x){la+=+x.latitude;lo+=+x.longitude;});
      return {q:q,label:j["place name"]+", "+sa,lat:la/ps.length,lon:lo/ps.length};});
  });
}

/* ---------- cards ---------- */
var clockT=null;
function stopClock(){if(clockT){clearInterval(clockT);clockT=null;}}
function greet(){var h=new Date().getHours();return h<12?"Good morning":h<17?"Good afternoon":"Good evening";}
function clockHTML(){
  var d=new Date(),h=d.getHours(),ap=h<12?"AM":"PM",hr=h%12||12;
  return '<div class="label">'+esc(greet())+(P&&P.name?', '+esc(P.name):'')+'</div><div class="time">'+hr+':'+pad(d.getMinutes())+' <span style="font-size:1rem">'+ap+'</span></div>'+
    '<div class="date">'+d.toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric"})+'</div>';
}
var WX={0:"Clear",1:"Mostly clear",2:"Partly cloudy",3:"Cloudy",45:"Fog",48:"Fog",51:"Light drizzle",53:"Drizzle",55:"Heavy drizzle",56:"Freezing drizzle",57:"Freezing drizzle",61:"Light rain",63:"Rain",65:"Heavy rain",66:"Freezing rain",67:"Freezing rain",71:"Light snow",73:"Snow",75:"Heavy snow",77:"Snow grains",80:"Light showers",81:"Showers",82:"Heavy showers",85:"Snow showers",86:"Snow showers",95:"Thunderstorm",96:"Thunderstorm, hail",99:"Thunderstorm, hail"};
function wxIcon(c){if(c===0||c===1)return "\u2600\uFE0F";if(c===2)return "\u26C5";if(c===3)return "\u2601\uFE0F";if(c===45||c===48)return "\uD83C\uDF2B\uFE0F";if((c>=71&&c<=77)||c===85||c===86)return "\u2744\uFE0F";if(c>=95)return "\u26C8\uFE0F";if(c>=51)return "\uD83C\uDF27\uFE0F";return "\u2601\uFE0F";}
function place(){return (P&&P.place)||DEFAULT_PLACE;}
function wxURL(){var p=place();return "https://api.open-meteo.com/v1/forecast?latitude="+p.lat+"&longitude="+p.lon+"&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=auto&forecast_days=5";}
/* Open-Meteo first (same as the iPad app). If it fails or is rate-limited, fall back to the free US National Weather Service. */
function fetchWeather(u){return getJSON(u).catch(function(){return fetchNWS();});}
function nwsCode(t){t=String(t).toLowerCase();if(/thunder/.test(t))return 95;if(/snow|flurr/.test(t))return 73;if(/sleet|freezing|ice/.test(t))return 66;if(/shower/.test(t))return 80;if(/rain/.test(t))return 63;if(/drizzle/.test(t))return 53;if(/fog|haze|smoke/.test(t))return 45;
  if(/partly/.test(t))return 2;if(/mostly sunny|mostly clear/.test(t))return 1;if(/cloud|overcast/.test(t))return 3;return 0;}
function fetchNWS(){
  var p=place();
  return getJSON("https://api.weather.gov/points/"+(+p.lat).toFixed(4)+","+(+p.lon).toFixed(4)).then(function(pt){
    return Promise.all([getJSON(pt.properties.forecastHourly),getJSON(pt.properties.forecast)]);
  }).then(function(r){
    var hr=r[0].properties.periods[0],per=r[1].properties.periods,days={},order=[];
    per.forEach(function(x){var d=x.startTime.slice(0,10);if(!days[d]){days[d]={max:null,min:null,pop:0,code:null};order.push(d);}var o=days[d];
      if(x.isDaytime){o.max=x.temperature;o.code=nwsCode(x.shortForecast);}else{o.min=x.temperature;if(o.code==null)o.code=nwsCode(x.shortForecast);}
      var pp=x.probabilityOfPrecipitation&&x.probabilityOfPrecipitation.value;if(pp!=null&&pp>o.pop)o.pop=pp;});
    order=order.slice(0,5);
    var mx=order.map(function(d){return days[d].max!=null?days[d].max:hr.temperature;}),mn=order.map(function(d,i){return days[d].min!=null?days[d].min:(days[order[i+1]]&&days[order[i+1]].min!=null?days[order[i+1]].min:mx[i]);});
    return {source:"National Weather Service",current:{temperature_2m:hr.temperature,apparent_temperature:hr.temperature,weather_code:nwsCode(hr.shortForecast),wind_speed_10m:parseInt(hr.windSpeed,10)||0},
      daily:{time:order,temperature_2m_max:mx,temperature_2m_min:mn,precipitation_probability_max:order.map(function(d){return days[d].pop;}),weather_code:order.map(function(d){return days[d].code;})}};
  });
}
function weatherHTML(j){
  var p=place(),head='<div class="label"><span>Weather &middot; '+esc(p.label)+'</span></div>';
  if(j==="err")return head+'<div class="hint">Couldn\u2019t load the weather right now.</div>';
  if(!j)return head+'<div class="hint">Loading weather\u2026</div>';
  var c=j.current,d=j.daily;
  var h=head+'<div class="wxnow"><div class="ic">'+wxIcon(c.weather_code)+'</div><div><div class="t">'+Math.round(c.temperature_2m)+'&deg;</div><div class="c">'+esc(WX[c.weather_code]||"")+' &middot; feels '+Math.round(c.apparent_temperature)+'&deg; &middot; wind '+Math.round(c.wind_speed_10m)+' mph</div>'+
    '<div class="c">High '+Math.round(d.temperature_2m_max[0])+'&deg; / Low '+Math.round(d.temperature_2m_min[0])+'&deg; &middot; '+(d.precipitation_probability_max[0]==null?'':Math.round(d.precipitation_probability_max[0])+'% rain')+'</div></div></div>';
  h+='<div class="wxdays">'+d.time.map(function(t,i){var dt=new Date(t+"T12:00:00");return '<div>'+(i===0?'Today':dt.toLocaleDateString("en-US",{weekday:"short"}))+'<b>'+wxIcon(d.weather_code[i])+'</b>'+Math.round(d.temperature_2m_max[i])+'&deg;/'+Math.round(d.temperature_2m_min[i])+'&deg;</div>';}).join("")+'</div>';
  return h;
}
/* Music apps a family member can pick in setup or Settings. Station taps open the chosen app by search link (universal link), web page if the app isn't installed. */
var MUSIC_APPS=[
 {id:"apple",label:"Apple Music",icon:"\uD83C\uDF4E",url:function(q){return "https://music.apple.com/us/search?term="+encodeURIComponent(q);}},
 {id:"spotify",label:"Spotify",icon:"\uD83C\uDFA7",url:function(q){return "https://open.spotify.com/search/"+encodeURIComponent(q);}},
 {id:"pandora",label:"Pandora",icon:"\uD83D\uDCFB",url:function(q){return "https://www.pandora.com/search/"+encodeURIComponent(q)+"/all";}},
 {id:"iheart",label:"iHeartRadio",icon:"\u2764\uFE0F",url:function(q){return "https://www.iheart.com/search/?q="+encodeURIComponent(q);}},
 {id:"youtube",label:"YouTube Music",icon:"\u25B6\uFE0F",url:function(q){return "https://music.youtube.com/search?q="+encodeURIComponent(q);}},
 {id:"amazon",label:"Amazon Music",icon:"\uD83C\uDFB6",url:function(q){return "https://music.amazon.com/search/"+encodeURIComponent(q);}},
 {id:"none",label:"No music app",icon:"\uD83D\uDD07",url:function(q){return "https://www.google.com/search?q="+encodeURIComponent(q+" radio");}}
];
function musicApp(id){for(var i=0;i<MUSIC_APPS.length;i++)if(MUSIC_APPS[i].id===id)return MUSIC_APPS[i];return MUSIC_APPS[2];}
function musicAppPicker(cur){return '<div class="themes musicapps">'+MUSIC_APPS.map(function(m){return '<button type="button" class="theme'+(m.id===cur?' on':'')+'" data-ma="'+m.id+'"><span class="sw" style="background:var(--soft2,#eee);font-size:24px">'+m.icon+'</span><span>'+esc(m.label)+(m.id==="none"?'<small>Show stations as a web search</small>':'')+'</span></button>';}).join("")+'</div>';}
/* Rick's Pandora stations from the iPad app, matched to music choices. In Pandora they open his station; in other apps they search for the same station name. */
var RICK_STATIONS={"80s":{label:"Thompson Twins Radio",url:"https://pandora.app.link/HAOHo0SbR7b"},"90s & 2000s hits":{label:"90s, 2000s & Today's Hits",url:"https://pandora.app.link/gCES1f7fR7b"},
 "Yacht rock":{label:"Sailing Radio",url:"https://pandora.app.link/AbaBEHIfR7b"},"R&B & soul":{label:"Bruno Mars Radio",url:"https://pandora.app.link/vWsf4ScgR7b"}};
var GENRE_Q={"Country":"Today's Country Radio","Classic rock":"Classic Rock Radio","80s":"80s Hits Radio","90s & 2000s hits":"90s Hits Radio","Today's pop":"Today's Hits Radio","Christmas":"Christmas Radio","Gospel & worship":"Contemporary Christian Radio","Oldies":"Oldies Radio","R&B & soul":"Classic Soul Radio","Hip hop":"Hip Hop Radio","Tejano":"Tejano Radio","Jazz":"Smooth Jazz Radio","Yacht rock":"Yacht Rock Radio","Kids songs":"Kids Radio"};
function musicHTML(){
  var a=P||blankProfile(),out=[],app=musicApp(a.music_app||"pandora"),sub=app.id==="none"?"Web search":app.label;
  words(a.music_other).forEach(function(artist){
    var A=artist.replace(/\b\w/g,function(c){return c.toUpperCase();});
    out.push({icon:"\uD83C\uDFA4",label:A+" Radio",sub:sub,url:app.url(artist+" radio")});
  });
  (a.music||[]).forEach(function(g){
    if(RICK_STATIONS[g])out.push({icon:"\u2B50",label:RICK_STATIONS[g].label,sub:app.id==="pandora"?"Rick\u2019s Pandora station":sub,url:app.id==="pandora"?RICK_STATIONS[g].url:app.url(RICK_STATIONS[g].label)});
    else out.push({icon:"\uD83D\uDCFB",label:GENRE_Q[g]||g,sub:sub,url:app.url(GENRE_Q[g]||g)});
  });
  if(!out.length)Object.keys(RICK_STATIONS).forEach(function(k){out.push({icon:"\u2B50",label:RICK_STATIONS[k].label,sub:app.id==="pandora"?"Rick\u2019s Pandora station":sub,url:app.id==="pandora"?RICK_STATIONS[k].url:app.url(RICK_STATIONS[k].label)});});
  return '<div class="label"><span>Music</span><button class="btn small alt" data-edit="music">Change</button></div><p class="hint" style="margin:0 0 8px">'+(app.id==="none"?'Opens a <b>web search</b>':'Opens in <b>'+esc(app.label)+'</b>')+' &middot; <button class="linkbtn" data-edit="music_app">Change app</button></p><div class="stations">'+out.slice(0,6).map(function(s){return '<a class="station" href="'+esc(s.url)+'" target="_blank" rel="noopener"><i>'+s.icon+'</i><span>'+esc(s.label)+'<small>'+esc(s.sub)+'</small></span></a>';}).join("")+'</div>';
}
function timersHTML(){
  return '<div class="label"><span>Kitchen timers</span></div><div class="timers">'+S.timers.map(function(t,i){return '<div class="tmr'+(t.run?' run':'')+'" id="tmr'+i+'"><div class="progress">'+esc(t.label)+'</div><div class="tv" id="tv'+i+'">'+fmtMs(left(t))+'</div><div class="tb">'+
    '<button data-tadd="'+i+'" data-m="1">+1m</button><button data-tadd="'+i+'" data-m="5">+5m</button><button data-tadd="'+i+'" data-m="10">+10m</button>'+
    '<button class="go" data-tgo="'+i+'">'+(t.run?'Pause':'Start')+'</button><button data-treset="'+i+'">Reset</button></div></div>';}).join("")+'</div>';
}
function left(t){return t.run?Math.max(0,t.end-Date.now()):t.rem;}
function fmtMs(ms){var s=Math.ceil(ms/1000),h=Math.floor(s/3600),m=Math.floor(s%3600/60);s=s%60;return (h?h+":"+pad(m):m)+":"+pad(s);}
function bindTimers(){
  each("[data-tadd]",function(b){b.onclick=function(){var t=S.timers[+b.getAttribute("data-tadd")],ms=+b.getAttribute("data-m")*60000;if(t.run)t.end+=ms;else t.rem+=ms;save();refreshTimers();};});
  each("[data-tgo]",function(b){b.onclick=function(){unlockAudio();var t=S.timers[+b.getAttribute("data-tgo")];if(t.run){t.rem=left(t);t.run=false;}else if(t.rem>0){t.end=Date.now()+t.rem;t.run=true;}save();refreshTimers();};});
  each("[data-treset]",function(b){b.onclick=function(){var t=S.timers[+b.getAttribute("data-treset")];t.run=false;t.rem=0;t.end=0;save();refreshTimers();};});
}
function refreshTimers(){var c=$("card-timers");if(c){c.innerHTML=timersHTML();bindTimers();}}
var actx=null,beepT=null;
function unlockAudio(){try{if(!actx){var AC=window.AudioContext||window.webkitAudioContext;if(AC)actx=new AC();}if(actx&&actx.state==="suspended")actx.resume();}catch(e){}}
function beep(){try{if(!actx)return;var o=actx.createOscillator(),g=actx.createGain();o.frequency.value=880;o.connect(g);g.connect(actx.destination);g.gain.setValueAtTime(.25,actx.currentTime);o.start();o.stop(actx.currentTime+.35);}catch(e){}}
setInterval(function(){
  S.timers.forEach(function(t,i){
    if(!t.run)return;var l=left(t),el=$("tv"+i);if(el)el.textContent=fmtMs(l);
    if(l<=0){t.run=false;t.rem=0;save();refreshTimers();$("alarmname").textContent=t.label+" is done";$("alarm").hidden=false;beep();clearInterval(beepT);beepT=setInterval(beep,900);try{navigator.vibrate&&navigator.vibrate([400,200,400]);}catch(e){}}
  });
},500);
$("alarm").onclick=function(){$("alarm").hidden=true;clearInterval(beepT);};
function chiDate(d){return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());}
function tvHTML(j){
  var head='<div class="label"><span>On TV tonight</span></div>';
  if(j==="err")return head+'<div class="hint">Couldn\u2019t load the TV list.</div>';if(!j)return head+'<div class="hint">Loading\u2026</div>';
  var today=chiDate(new Date()),dow=new Date().getDay();
  var list=(j.dated||[]).filter(function(x){return x.date===today;}).concat((j.weekly||[]).filter(function(x){return x.day===dow;}));
  var lab="Tonight";
  if(!list.length){list=(j.dated||[]).filter(function(x){return x.date>today;}).slice(0,3);lab="Coming up";}
  if(!list.length)return head+'<div class="hint">Nothing listed yet.</div>';
  return head+'<div class="lines">'+list.slice(0,5).map(function(x){return '<div><b>'+esc(x.time||"")+'</b> '+esc(x.show)+' <small>'+esc(x.where||"")+(lab==="Coming up"?' &middot; '+esc(new Date(x.date+"T12:00:00").toLocaleDateString("en-US",{weekday:"short",month:"short",day:"numeric"})):'')+'</small></div>';}).join("")+'</div>';
}
function gamesHTML(j){
  var head='<div class="label"><span>Game day</span></div>';
  if(j==="err")return head+'<div class="hint">Couldn\u2019t load games.</div>';if(!j)return head+'<div class="hint">Loading\u2026</div>';
  return head+'<div class="lines">'+(j.teams||[]).map(function(t){var g=t.game;if(!t.ok||!g)return '<div><b>'+esc(t.label)+'</b> <small>No game listed</small></div>';
    var when=g.start?new Date(g.start).toLocaleString("en-US",{weekday:"short",month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}):"";
    var vs=(g.homeAway==="home"?"vs ":"at ")+esc(g.opponent||g.opponentName||"");
    var sc=(g.state==="in"||g.state==="post")&&g.scoreUs!=null?' &middot; <b>'+g.scoreUs+'-'+g.scoreThem+'</b> '+esc(g.statusText||""):'';
    return '<div><b>'+esc(t.label)+'</b> '+vs+sc+'<br><small>'+(g.state==="pre"?esc(when)+(g.timeTbd?' (time TBD)':''):esc(g.statusText||""))+'</small></div>';}).join("")+'</div>';
}
function countdownsHTML(j){
  var head='<div class="label"><span>Countdowns</span></div>';
  if(j==="err")return head+'<div class="hint">Couldn\u2019t load countdowns.</div>';if(!j)return head+'<div class="hint">Loading\u2026</div>';
  var now=new Date(),t0=new Date(now.getFullYear(),now.getMonth(),now.getDate());
  var rows=(j.items||[]).map(function(it){var d;if(it.date){var p=it.date.split("-");d=new Date(+p[0],+p[1]-1,+p[2]);}else{d=new Date(now.getFullYear(),it.month-1,it.day);if(d<t0)d=new Date(now.getFullYear()+1,it.month-1,it.day);}
    return {label:it.label,days:Math.round((d-t0)/864e5)};}).filter(function(r){return r.days>=0;}).sort(function(a,b){return a.days-b.days;});
  return head+rows.map(function(r){return '<div class="count"><span>'+esc(r.label)+'</span><b>'+(r.days===0?'Today!':r.days+' day'+(r.days===1?'':'s'))+'</b></div>';}).join("");
}
function newsHTML(j){
  var head='<div class="label"><span>Headlines</span></div>';
  if(j==="err")return head+'<div class="hint">Couldn\u2019t load headlines.</div>';if(!j)return head+'<div class="hint">Loading\u2026</div>';
  return head+'<div class="lines">'+(j.items||[]).slice(0,5).map(function(x){return '<div>'+esc(x.title)+' <small>'+esc(x.source||"")+'</small></div>';}).join("")+'</div>';
}
var CARD_DATA={weather:{url:wxURL,fn:weatherHTML,ttl:15*60e3,fetch:fetchWeather},tv:{url:function(){return "../tv.json?t="+Date.now();},fn:tvHTML,ttl:30*60e3},
 games:{url:function(){return "../dashboard/sports.json?t="+Date.now();},fn:gamesHTML,ttl:10*60e3},countdowns:{url:function(){return "../dashboard/countdowns.json?t="+Date.now();},fn:countdownsHTML,ttl:60*60e3},
 news:{url:function(){return "../dashboard/headlines.json?t="+Date.now();},fn:newsHTML,ttl:20*60e3}};
function fillCard(name){
  var cd=CARD_DATA[name],el=$("card-"+name);if(!el)return;
  var u=cd.url(),key=name==="weather"?u:name,c=dataCache[key];
  el.innerHTML=cd.fn(c?c.data:null);
  if(c&&Date.now()-c.at<cd.ttl)return;
  (cd.fetch?cd.fetch(u):getJSON(u)).then(function(j){dataCache[key]={data:j,at:Date.now()};},function(){dataCache[key]={data:(c&&c.data&&c.data!=="err")?c.data:"err",at:Date.now()-cd.ttl+60e3};})
   .then(function(){var e2=$("card-"+name);if(e2)e2.innerHTML=cd.fn(dataCache[key].data);});
}

/* ---------- screens ---------- */
function on(card){return !P||!P.cards||P.cards[card]!==false;}
function home(){
  var h='<div class="wrap">'+header();
  if(S.v1import){h+='<div class="note" style="border-style:solid">New: your app can have your own colors, weather and music. <button class="btn small" id="v2go">Set it up</button></div>';}
  if(on("clock"))h+='<div class="card hello" id="card-clock">'+clockHTML()+'</div>';
  if(on("weather"))h+='<div class="card" id="card-weather"></div>';
  var hearts=S.hearts.map(bySlug).filter(Boolean);
  h+='<div class="sec">&#9829; My Favorites</div>';
  if(!recipes.length)h+='<p class="hint">Loading recipes\u2026</p>';
  else if(hearts.length)h+=hearts.map(function(r){return recipeRow(r);}).join("");
  else h+='<p class="hint">Tap the &#9825; on any recipe to save it here.</p>';
  if(recipes.length){
    var picks=recipes.map(function(r){return {r:r,a:analyze(r)};}).filter(function(x){return x.a.fav&&!isHeart(x.r.slug);});
    picks=shuffleStable(picks).slice(0,4);
    if(picks.length){h+='<div class="sec">&#9733; Picked for you<button data-nav="recipes">See all</button></div>'+picks.map(function(x){return recipeRow(x.r,x.a);}).join("");}
    else h+='<button class="btn alt" data-nav="recipes">Browse all '+recipes.length+' recipes</button>';
  }
  if(loadErr)h+='<div class="warnbox">'+esc(loadErr)+'</div>';
  h+='<div style="height:8px"></div>';
  if(on("timers"))h+='<div class="card" id="card-timers">'+timersHTML()+'</div>';
  if(on("music"))h+='<div class="card" id="card-music">'+musicHTML()+'</div>';
  ["tv","games","countdowns","news"].forEach(function(c){if(on(c))h+='<div class="card" id="card-'+c+'"></div>';});
  h+='</div>'+nav("home");
  app.innerHTML=h;bindNav();bindRows(home);bindTimers();
  ["weather","tv","games","countdowns","news"].forEach(function(c){if(on(c))fillCard(c);});
  each("[data-edit=music]",function(b){b.onclick=function(){ui.from="home";startFlow(["music"],P,function(d){P=d;S.profile=P;save();sync();go("home");});};});
  each("[data-edit=music_app]",function(b){b.onclick=function(){ui.from="home";startFlow(["music_app"],P,function(d){P=d;S.profile=P;save();go("home");});};});
  if($("v2go"))$("v2go").onclick=function(){delete S.v1import;save();ui.from="home";startFlow(["name","theme","city","music","music_app"],P,function(d){P=d;S.profile=P;save();applyIdentity();sync();go("home");});};
  if(on("clock"))clockT=setInterval(function(){var c=$("card-clock");if(c)c.innerHTML=clockHTML();},15000);
}
var stableOrder=null;
function shuffleStable(a){if(!stableOrder){stableOrder={};shuffle(recipes).forEach(function(r,i){stableOrder[r.slug]=i;});}return a.slice().sort(function(x,y){return stableOrder[x.r.slug]-stableOrder[y.r.slug];});}
function recipeList(){
  var all=recipes.map(function(r){return {r:r,a:analyze(r)};}),q=ui.q.toLowerCase().trim();
  var cats=["All"];recipes.forEach(function(r){if(cats.indexOf(r.cat)<0)cats.push(r.cat);});
  var hidden=all.filter(function(x){return x.a.avoid.length;}).length;
  var list=all.filter(function(x){
    if(ui.cat!=="All"&&x.r.cat!==ui.cat)return false;
    if(q&&x.r.lc.indexOf(q)<0&&!ingOf(x.r).some(function(l){return l.toLowerCase().indexOf(q)>-1;}))return false;
    if(x.a.avoid.length&&!ui.showHidden)return false;return true;});
  list.sort(function(a,b){return (b.a.fav-a.a.fav)||0;});
  var h='<div class="wrap">'+header()+'<input type="search" id="q" placeholder="Search recipes or ingredients" value="'+esc(ui.q)+'">';
  h+='<div class="tabs" style="margin-top:8px">'+cats.map(function(c){return '<button class="tab'+(c===ui.cat?' on':'')+'" data-cat="'+esc(c)+'">'+esc(c)+'</button>';}).join("")+'</div>';
  if(!recipes.length)h+='<p class="hint">'+(loadErr?esc(loadErr):'Loading recipes\u2026')+'</p>';
  h+='<div class="sec">'+(q?'Results':esc(ui.cat==="All"?"All recipes":ui.cat))+' ('+list.length+')</div>'+list.map(function(x){return recipeRow(x.r,x.a);}).join("");
  if(hidden)h+='<button class="btn alt" id="hid">'+(ui.showHidden?'Hide foods I skip':'Show '+hidden+' recipe'+(hidden>1?'s':'')+' with foods I skip')+'</button>';
  h+='<div class="note">Warnings come from each recipe\u2019s real ingredient list, read from the recipe cards. They can still miss things (like brands or hidden ingredients), so always check the card if you have an allergy.</div></div>'+nav("recipes");
  app.innerHTML=h;bindNav();bindRows(recipeList);
  var qi=$("q");qi.oninput=function(){ui.q=qi.value;var pos=qi.selectionStart;recipeList();var n=$("q");n.focus();try{n.setSelectionRange(pos,pos);}catch(e){}};
  each("[data-cat]",function(b){b.onclick=function(){ui.cat=b.getAttribute("data-cat");recipeList();};});
  if($("hid"))$("hid").onclick=function(){ui.showHidden=!ui.showHidden;recipeList();};
}
function recipeView(){
  var r=bySlug(ui.recipe);if(!r){go("recipes");return;}
  var a=analyze(r),ings=ingOf(r),hh=isHeart(r.slug),note=ING[r.slug]&&ING[r.slug].note;
  var h='<div class="wrap"><div class="top"><button class="back" id="bk">&larr; Back</button><button class="heart'+(hh?' on':'')+'" id="hrt" aria-label="Favorite">'+(hh?'&#9829;':'&#9825;')+'</button></div>';
  h+='<h1>'+esc(r.title)+'</h1><p class="hint">'+esc(r.cat)+(a.fav?' &middot; &#9733; your kind of food':'')+'</p>';
  if(a.avoid.length)h+='<div class="warnbox"><b>Has foods you skip:</b> '+esc(a.avoid.join(", ").toLowerCase())+'</div>';
  if(a.warn.length)h+='<div class="warnbox"><b>&#9888; Check this:</b> '+esc(a.warn.join(", ").toLowerCase())+'. The highlighted ingredients below are why.</div>';
  h+='<button class="btn" id="add">&#128722; Add ingredients to my grocery list</button>';
  h+='<a class="btn alt" href="'+pdfUrl(r)+'" target="_blank" rel="noopener">&#128196; Open the full recipe card</a>';
  h+='<div class="sec">Ingredients ('+ings.length+')</div>';
  if(ings.length)h+='<ul class="ings">'+ings.map(function(l,i){return '<li class="'+(a.lines[i]?'hit':'')+'">'+esc(l)+'</li>';}).join("")+'</ul>';
  else h+='<p class="hint">No ingredient list for this one yet. Open the full card to see what you need.</p>';
  if(note)h+='<div class="note">'+esc(note)+'</div>';
  h+='</div>'+nav(ui.from==="home"?"home":"recipes");
  app.innerHTML=h;bindNav();
  $("bk").onclick=function(){go(ui.from||"recipes");};
  $("hrt").onclick=function(){toggleHeart(r.slug);recipeView();};
  $("add").onclick=function(){addToGrocery(r);recipeView();};
}
function grocery(){
  var g=S.grocery,open=g.filter(function(x){return !x.d;}),done=g.filter(function(x){return x.d;});
  var h='<div class="wrap">'+header()+'<h2>Grocery list</h2><p class="hint">Add a recipe\u2019s ingredients from its page, or type items here. Saved on this phone.</p>';
  h+='<div class="row"><input type="text" id="gi" placeholder="Add an item" maxlength="80" style="margin-top:0"><button class="btn small" id="ga" style="min-height:52px">Add</button></div>';
  function li(x){var i=g.indexOf(x),multi=x.lines.length>1;
    var main=multi?x.name:(x.lines[0]||x.name),sub=(multi?x.lines.join(" + "):"")+(x.recipes.length?(multi?" \u00b7 ":"")+x.recipes.join(", "):"");
    return '<li class="'+(x.d?'done':'')+'"><input type="checkbox" data-k="'+i+'" '+(x.d?'checked':'')+' aria-label="Got it"><div class="gt"><span>'+esc(main)+'</span>'+(sub?'<small>'+esc(sub)+'</small>':'')+'</div><button class="x" data-r="'+i+'" aria-label="Remove">&times;</button></li>';}
  h+='<ul class="list" style="margin-top:8px">'+open.map(li).join("")+done.map(li).join("")+'</ul>';
  if(!g.length)h+='<p class="hint" style="margin-top:16px">Your list is empty. Open a recipe and tap \u201cAdd ingredients to my grocery list.\u201d</p>';
  if(open.length)h+='<div class="row"><button class="btn" id="gs">'+(navigator.share?'&#128228; Share list':'&#128203; Copy list')+'</button>'+(navigator.share?'<button class="btn alt" id="gc">Copy</button>':'')+'</div>';
  if(done.length)h+='<button class="btn alt" id="gx">Clear '+done.length+' checked item'+(done.length>1?'s':'')+'</button>';
  if(g.length)h+='<button class="btn ghost" id="gz">Clear the whole list</button>';
  h+='</div>'+nav("grocery");
  app.innerHTML=h;bindNav();
  function add(){var v=$("gi").value.trim();if(!v)return;S.grocery.unshift({key:groceryKey(v)||v.toLowerCase(),name:v,lines:[],recipes:[],d:false,manual:true});save();grocery();$("gi").focus();}
  $("ga").onclick=add;$("gi").onkeydown=function(e){if(e.key==="Enter")add();};
  each("[data-k]",function(c){c.onchange=function(){g[+c.getAttribute("data-k")].d=c.checked;save();grocery();};});
  each("[data-r]",function(c){c.onclick=function(){g.splice(+c.getAttribute("data-r"),1);save();grocery();};});
  if($("gs"))$("gs").onclick=shareList;if($("gc"))$("gc").onclick=function(){copyText(groceryText());};
  if($("gx"))$("gx").onclick=function(){S.grocery=g.filter(function(x){return !x.d;});save();grocery();};
  if($("gz"))$("gz").onclick=function(){if(confirm("Clear the whole grocery list?")){S.grocery=[];save();grocery();}};
}
var syncT=null;function syncSoon(){clearTimeout(syncT);syncT=setTimeout(sync,2500);}
function settings(){
  var a=P,t=themeOf(a.theme);
  var h='<div class="wrap">'+header()+'<h2>Settings</h2>';
  h+='<div class="card"><div class="label">Your app\u2019s name</div><div class="row"><input type="text" id="sn" value="'+esc(a.name)+'" maxlength="24" autocapitalize="words" style="margin-top:0"><button class="btn small" id="sns" style="min-height:52px">Save</button></div><p class="hint" style="margin:8px 0 0">Shows as \u201c'+esc(appName())+'\u201d</p></div>';
  h+='<div class="card"><div class="label">Colors</div><div class="themes">'+THEMES.map(function(x){return '<button class="theme'+(x.id===a.theme?' on':'')+'" data-th="'+x.id+'"><span class="sw" style="background:linear-gradient(135deg,'+x.accent+','+shade(x.accent,-28)+')">'+esc((a.name||"K").charAt(0).toUpperCase())+'</span><span>'+esc(x.label)+'</span></button>';}).join("")+'</div></div>';
  h+='<div class="card"><div class="label">Weather location</div><div class="row"><input type="text" id="sc" value="'+esc(a.city||"")+'" placeholder="City, ST or ZIP" style="margin-top:0"><button class="btn small" id="scs" style="min-height:52px">Save</button></div><p class="hint" id="scp" style="margin:8px 0 0">Now: '+esc(place().label)+'</p></div>';
  h+='<div class="card"><div class="label">Your answers</div><p class="hint" style="margin:0">Loves: '+esc((a.favorites||[]).concat(words(a.favorites_other)).join(", ")||"\u2014")+'<br>Skips: '+esc((a.avoid||[]).concat(words(a.avoid_other)).join(", ")||"\u2014")+'<br>Allergies/diet: '+esc((a.allergies||[]).concat(words(a.allergies_other)).join(", ")||"\u2014")+'<br>Music: '+esc((a.music||[]).concat(words(a.music_other)).join(", ")||"\u2014")+'</p>'+
    '<button class="btn alt" id="sfood">Change food answers</button><button class="btn alt" id="smusic">Change music</button></div>';
  h+='<div class="card" id="set-musicapp"><div class="label">Music app</div><p class="hint" style="margin:0 0 8px">Stations on your Home screen open in this app. Now: <b>'+esc(musicApp(a.music_app||"pandora").label)+'</b></p>'+musicAppPicker(a.music_app||"pandora")+'</div>';
  h+='<div class="card"><div class="label">Cards on my Home screen</div>'+CARD_LIST.map(function(c){return '<label class="tog"><span>'+esc(c[1])+'</span><span class="sw2"><input type="checkbox" data-card="'+c[0]+'" '+(on(c[0])?'checked':'')+'><span></span></span></label>';}).join("")+'</div>';
  h+='<div class="card"><div class="label">Put it on your iPhone</div><div class="row" style="align-items:flex-start"><img src="'+ICON180+'" alt="" style="width:60px;height:60px;border-radius:14px"><p class="hint" style="margin:0">In Safari, tap the Share button <b>&#11014;&#65039;</b>, then <b>Add to Home Screen</b>. It will be called \u201c'+esc(appName())+'\u201d with this icon. If you change your name or colors later, delete the old icon and add it again.</p></div></div>';
  h+='<p class="hint" style="text-align:center">'+(S.pending?'Answers saved on this phone. Will share with Rick when online.':S.synced?'Your answers are shared with Rick &#10003;':'')+'</p>';
  h+='<button class="btn danger" id="reset">Start over</button></div>'+nav("settings");
  app.innerHTML=h;bindNav();
  $("sns").onclick=function(){a.name=$("sn").value.trim().slice(0,24);save();applyIdentity();syncSoon();settings();toast("Now it\u2019s "+appName());};
  each("[data-th]",function(b){b.onclick=function(){a.theme=b.getAttribute("data-th");save();applyIdentity();syncSoon();settings();};});
  $("scs").onclick=function(){var v=$("sc").value.trim();if(!v){a.city="";a.place=null;save();applyIdentity();settings();return;}
    $("scp").textContent="Finding "+v+"\u2026";geocode(v).then(function(pl){a.city=v;a.place=pl;save();applyIdentity();syncSoon();settings();toast("Weather set to "+pl.label);},function(){$("scp").textContent="Couldn\u2019t find that place. Try \u201cCity, ST\u201d or a ZIP.";});};
  $("sfood").onclick=function(){ui.from="settings";startFlow(["favorites","avoid","allergies"],P,function(d){P=d;S.profile=P;save();sync();go("settings");});};
  each("#set-musicapp [data-ma]",function(b){b.onclick=function(){a.music_app=b.getAttribute("data-ma");save();settings();toast("Music opens in "+musicApp(a.music_app).label);};});
  $("smusic").onclick=function(){ui.from="settings";startFlow(["music"],P,function(d){P=d;S.profile=P;save();sync();go("settings");});};
  each("[data-card]",function(c){c.onchange=function(){a.cards=a.cards||{};a.cards[c.getAttribute("data-card")]=c.checked;save();applyIdentity();syncSoon();};});
  $("reset").onclick=function(){if(confirm("Start over? This clears your name, colors, favorites and grocery list on this phone.")){localStorage.removeItem(LS);localStorage.removeItem(LS1);location.href=BASE_URL;}};
}

/* ---------- boot ---------- */
function buildRecipes(m){var out=[];Object.keys(m||{}).forEach(function(cat){(m[cat]||[]).forEach(function(r){if(r&&r[0]&&r[1])out.push({title:String(r[0]),slug:String(r[1]),cat:cat,lc:String(r[0]).toLowerCase()});});});return out;}
function loadData(){
  loadErr="";
  fetch("../build.txt?t="+Date.now(),{cache:"no-store"}).then(function(r){return r.ok?r.text():"";}).catch(function(){return "";})
  .then(function(b){BUILD=String(b||"").trim().slice(0,40);
    return Promise.all([getJSON("../recipes/manifest.json?v="+encodeURIComponent(BUILD||Date.now())),getJSON("ingredients.json?v="+encodeURIComponent(BUILD||Date.now())).catch(function(){return {recipes:{}};})]);})
  .then(function(res){recipes=buildRecipes(res[0]);ING=(res[1]&&res[1].recipes)||{};if(!recipes.length)loadErr="The recipe list is empty right now.";if(view!=="flow"&&view!=="welcome")render();})
  .catch(function(){loadErr="Couldn\u2019t load the recipes. Check your connection.";if(view!=="flow"&&view!=="welcome")render();});
}
applyIdentity();
render();
loadData();
if(P&&S.pending)sync();
})();
