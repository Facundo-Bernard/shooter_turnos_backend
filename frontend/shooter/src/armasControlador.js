export function montar(vista) {
    const $=id=>vista.querySelector("#" + window.CSS.escape(id)),base='/api/admin/shooter/armas';
    let editing=null, imageUrl='',offset=0;
    async function request(url,options={}){
      const response=await fetch(url,{...options,headers:{...window.shooterSession.headers(),...options.headers}});
      if(!response.ok){
        let data;try{data=await response.json()}catch{}
        throw Error(response.status===401||response.status===403?'Ingresá al panel con una cuenta administradora.':typeof data?.detail==='string'?data.detail:'Error '+response.status);
      }
      return response.json();
    }
    function status(message){$('status').textContent=message}
    function reset(){
      editing=null;imageUrl='';$('form').reset();$('preview').hidden=true;$('preview').removeAttribute('src');
      $('save').textContent='Guardar arma';
    }
    function edit(arma){
      reset();editing=arma;imageUrl=arma.imagen;
      $('nombre').value=arma.nombre;$('dano').value=arma.dano_base;$('balas').value=arma.balas_base;
      if(imageUrl){$('preview').src=imageUrl;$('preview').hidden=false}
      $('save').textContent='Guardar cambios';$('nombre').focus();
    }
    async function list(append=false){
      if(!append){offset=0;$('list').replaceChildren()}
      const data=await request(base+'?skip='+offset+'&limit=100');
      for(const arma of data){
        const card=document.createElement('article'),title=document.createElement('h3'),info=document.createElement('p'),button=document.createElement('button');
        title.textContent=arma.nombre;info.textContent='Daño base '+arma.dano_base+' · Balas base '+arma.balas_base;
        card.append(title,info);
        if(arma.imagen){const img=document.createElement('img');img.src=arma.imagen;img.alt=arma.nombre;card.append(img)}
        button.textContent='Editar';button.onclick=()=>edit(arma);card.append(button);$('list').append(card);
      }
      offset+=data.length;$('more').hidden=data.length<100;
    }
    let previewUrl;
    $('file').onchange=()=>{
      if(previewUrl)URL.revokeObjectURL(previewUrl);
      if($('file').files[0]){$('preview').src=previewUrl=URL.createObjectURL($('file').files[0]);$('preview').hidden=false}
      else if(imageUrl){$('preview').src=imageUrl;$('preview').hidden=false}
      else $('preview').hidden=true;
    };
    $('cancel').onclick=()=>{reset();status('')};
    $('form').onsubmit=async e=>{
      e.preventDefault();$('save').disabled=true;
      try{
        const file=$('file').files[0];
        if(file){
          const form=new window.FormData();form.append('file',file);
          const uploaded=await request(base+'/upload-imagen',{method:'POST',body:form});
          imageUrl=uploaded.url;
        }
        const data={nombre:$('nombre').value,dano_base:Number($('dano').value),balas_base:Number($('balas').value),imagen:imageUrl};
        if(editing)data.version=editing.version;
        await request(base+(editing?'/'+encodeURIComponent(editing.id):''),{method:editing?'PUT':'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
        reset();status('Arma guardada.');await list();
      }catch(err){status(err.message)}finally{$('save').disabled=false}
    };
    $('more').onclick=()=>list(true).catch(e=>status(e.message));
    list().catch(e=>status(e.message));
}
