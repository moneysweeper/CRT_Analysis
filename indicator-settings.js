function indicatorSettings(prefix,key,defaults,onSave=()=>{}){
const id=s=>document.getElementById(s),box=id(prefix+'Toggle'),dialog=id(prefix+'Dialog'),form=id(prefix+'Form')
const prefs={...defaults}
try{
 const saved=JSON.parse(localStorage.getItem(key))
 if(saved&&prefix==='st'){
  // Migrate a single-line profile without carrying over its old multiplier.
  if(saved.multiplier2==null)delete saved.multiplier
  delete saved.upColor2
  delete saved.downColor2
 }
 Object.assign(prefs,saved)
}catch{}
box.checked=!!prefs.enabled
function save(){
 prefs.enabled=box.checked
 try{localStorage.setItem(key,JSON.stringify(prefs))}catch{}
 onSave()
 draw()
}
const picker=id('stPicker'),preview=id('stPreview')
function showColor(field,color){
 field.value=color
 field.style.setProperty('--preview',color)
 field.title=color.toUpperCase()
}
for(const field of form.querySelectorAll('.stColor')){
 field.onclick=()=>{
  id('stPickerTitle').textContent=field.getAttribute('aria-label')+' · 256색'
  openLinePalette(id('stPalette'),field.value,color=>showColor(preview,color))
  id('stChoose').onclick=()=>{
   showColor(field,preview.value)
   picker.close()
  }
  picker.showModal()
 }
}
id('stBack').onclick=()=>picker.close()
function populate(values){
 for(const field of form.elements){
  if(!field.name)continue
  if(field.type==='button'){showColor(field,values[field.name]);continue}
  field[field.type==='checkbox'?'checked':'value']=values[field.name]
 }
}
function edit(){
 populate(prefs)
 dialog.showModal()
}
box.onchange=save
id(prefix+'Edit').onclick=edit
id(prefix+'Cancel').onclick=()=>dialog.close()
id(prefix+'Reset').onclick=()=>populate(defaults)
form.onsubmit=e=>{
 e.preventDefault()
 for(const field of form.elements){
  if(!field.name)continue
  prefs[field.name]=field.type==='checkbox'?field.checked:field.type==='number'?field.valueAsNumber:field.value
 }
 box.checked=true
 dialog.close()
 save()
}
return {prefs,box,edit}
}
