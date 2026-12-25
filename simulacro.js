"use strict";
const etiquetas = {"AI":"A-I","BIIA":"BII-A","BIIB":"BII-B","AIIA":"AII-A","AIIB":"AII-B","AIIIA":"AIII-A","AIIIB":"AIII-B","AIIIC":"AIII-C","BIIC":"BII-C"};
const $ = id => document.getElementById(id);
const el = (tag,contenido,clase) => {
  const nodo=document.createElement(tag);
  if (contenido != null) nodo.textContent=contenido;
  if (clase) nodo.className=clase;
  return nodo;
};
const N=40, AC=35, MS=40*60*1000;
const bancos=window.BANCOS || {};
const validas=b => (b?.preguntas || []).filter(q=>!q.revision && q.pregunta && q.respuesta && Object.hasOwn(q.opciones||{}, q.respuesta) && Object.keys(q.opciones).length>=2);
const bancoRepaso=b=>(b?.preguntas || []).filter(q=>q.pregunta && Object.keys(q.opciones||{}).length>=2);
let preguntasBalotario=[], indiceBalotario=0;
const bolillas=[];
const botonesCategoria=[];
const tamanosTexto=[85,100,115,130,145,160,175];
let indiceTexto=1;
let modoElegido=null, modoRonda="practica", modoConfirmado=false;
let elegido, conjunto=[], respondidas=[], actual=0, marcada=null, limite=0, timer, activo=false;
let nombreRonda="";
function saludoPostulante(evento){
  const nombre=$("nombre-postulante").value.trim().normalize("NFC");
  const saludo=$("saludo");
  if(!nombre){
    saludo.textContent="Bienvenido Postulante!";
    return;
  }
  let fuego=saludo.querySelector(".nombre-fuego");
  if(!fuego){
    fuego=el("strong",null,"nombre-fuego");
    saludo.replaceChildren("Bienvenido ",fuego,"!");
  }
  const letras=Array.from(nombre);
  const anteriores=Array.from(fuego.children);
  let inicio=0, final=0;
  while(inicio<letras.length && inicio<anteriores.length &&
    letras[inicio]===anteriores[inicio].textContent) inicio++;
  while(final<letras.length-inicio && final<anteriores.length-inicio &&
    letras[letras.length-1-final]===anteriores[anteriores.length-1-final].textContent) final++;

  // Conservar las letras que no cambiaron, incluso si todavia estan ardiendo.
  for(let i=inicio;i<anteriores.length-final;i++) anteriores[i].remove();
  const siguiente=final?anteriores[anteriores.length-final]:null;
  for(let i=inicio;i<letras.length-final;i++){
    const animar=evento?.type==="input" && letras[i].trim()!=="";
    const letra=el("span",letras[i],animar?"letra-fuego encendida":"letra-fuego");
    if(animar && i>inicio) letra.style.animationDelay=Math.min(i-inicio,20)*55+"ms";
    fuego.insertBefore(letra,siguiente);
  }
}
function pantalla(id){
  for (const s of ["portada","examen","balotario","resultado"]) $(s).hidden=s!==id;
  $("reloj").hidden=id!=="examen";
  $("reiniciar").hidden=id!=="examen" || modoRonda!=="practica";
  if(id==="resultado") $("saludo").textContent="Simulacro Terminado";
  else saludoPostulante();
  $("saludo").hidden=id==="examen"; $("marcador-examen").hidden=id!=="examen";
  const examenReal=modoRonda==="examen";
  $("marcador-examen").setAttribute("data-modo",modoRonda);
  $("pendientes-modo").hidden=!examenReal;
  $("leyenda-practica").hidden=examenReal;
  $("leyenda-examen").hidden=!examenReal;
  $("bolillas").setAttribute("aria-label",examenReal?"Estado de las preguntas":"Ir a preguntas respondidas");
  window.scrollTo(0,0);
}
function barajar(entrada){
  const a=[...entrada];
  for(let n=a.length-1; n>0; n--){const k=Math.floor(Math.random()*(n+1)); [a[n],a[k]]=[a[k],a[n]];}
  return a;
}
const numerosSenalesMoto=new Set([3,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,29,30,44,51,56,71,74,96,102,103]);
function esSenalMoto(q){return !/espec/i.test(q.materia) && numerosSenalesMoto.has(q.numero);}
function tieneFigura(q){return Boolean(q.imagen || Object.keys(q.imagenesOpciones||{}).length);}
function seleccionarMoto(entrada,cantidad){
  const senales=entrada.filter(esSenalMoto);
  const visuales=barajar(senales.filter(tieneFigura)).slice(0,Math.min(2,cantidad));
  const otrasSenales=barajar(senales.filter(q=>!visuales.includes(q))).slice(0,Math.max(0,Math.min(5,cantidad)-visuales.length));
  const base=[...visuales,...otrasSenales];
  return [...base,...barajar(entrada.filter(q=>!base.includes(q))).slice(0,cantidad-base.length)];
}
function muestra(entrada,categoria){
  const comunes=entrada.filter(q=>!/espec/i.test(q.materia));
  const especificas=entrada.filter(q=>/espec/i.test(q.materia));
  const moto=["BIIA","BIIB","BIIC"].includes(categoria);
  if(comunes.length>=20 && especificas.length>=20){
    const generales=moto?seleccionarMoto(comunes,20):barajar(comunes).slice(0,20);
    return barajar([...generales,...barajar(especificas).slice(0,20)]);
  }
  return moto?barajar(seleccionarMoto(entrada,N)):barajar(entrada).slice(0,N);
}
function actualizarCategorias(){
  $("paso-modo").hidden=modoConfirmado;
  $("continuar-modo").disabled=modoElegido===null;
  $("configuracion-postulante").hidden=!modoConfirmado;
  const repaso=modoElegido==="balotario";
  $("titulo-configuracion").textContent=repaso?"Balotario para postulantes a licencias de conducir":"Pr\u00e1ctica para postulantes a licencias de conducir";
  $("introduccion-examen").hidden=repaso;
  $("introduccion-balotario").hidden=!repaso;
  for(const {boton,n,total} of botonesCategoria){
    const cantidad=repaso?total:n;
    const disponible=repaso?cantidad>0:cantidad>=N;
    boton.disabled=!disponible || !modoConfirmado;
    boton.title=!disponible?"Banco no disponible":!modoConfirmado?"Confirma primero el modo del simulacro":"Preguntas listas: "+cantidad;
  }
}
function elegirModo(modo){
  if(activo)return;
  modoElegido=modo;
  actualizarCategorias();
}
function continuarModo(){
  if(activo || modoElegido===null || modoConfirmado)return;
  modoConfirmado=true;
  actualizarCategorias();
  $("nombre-postulante").focus();
}
function limpiarModo(){
  modoConfirmado=false;
  modoElegido=null;
  $("modo-practica").checked=false;
  $("modo-examen").checked=false;
  $("modo-balotario").checked=false;
  actualizarCategorias();
}
function aviso(c){
  if(modoElegido===null || !modoConfirmado)return;
  if(modoElegido==="balotario"){iniciarBalotario(c);return;}
  elegido=c;
  $("confirmar").textContent="¿Quieres comenzar la categoría "+etiquetas[c]+" en "+(modoElegido==="examen"?"Modo Examen":"Modo Práctica")+"?";
  const faltaNombre=!$("nombre-postulante").value.trim();
  $("campo-nombre-aviso").hidden=!faltaNombre;
  $("nombre-aviso").value="";
  $("comenzar").disabled=faltaNombre;
  $("aviso").showModal();
  if(faltaNombre)$("nombre-aviso").focus();
}
function verPortada(){
  clearInterval(timer); activo=false; limpiarModo(); pantalla("portada"); $("inicio").focus();
}
function actualizarReloj(){
  const segundos=Math.max(0,Math.ceil((limite-Date.now())/1000));
  const formato=n=>String(n).padStart(2,"0");
  $("tiempo").textContent="00:"+formato(Math.floor(segundos/60))+":"+formato(segundos%60);
  if(!segundos) terminar(true);
}
function comenzar(){
  if(modoElegido===null || !modoConfirmado || modoElegido==="balotario")return;
  const pedirNombre=!$("campo-nombre-aviso").hidden;
  const campo=pedirNombre?$("nombre-aviso"):$("nombre-postulante");
  const nombre=campo.value.trim().normalize("NFC");
  if(!nombre){
    $("campo-nombre-aviso").hidden=false;
    $("comenzar").disabled=true;
    $("nombre-aviso").focus();
    return;
  }
  nombreRonda=nombre;
  $("nombre-postulante").value=nombre;
  saludoPostulante();
  if($("aviso").open)$("aviso").close();
  const preguntas=validas(bancos[elegido]); if(preguntas.length<N) return;
  modoRonda=modoElegido;
  iniciarRonda(muestra(preguntas,elegido));
}
function iniciarRonda(preguntas){
  conjunto=preguntas; respondidas=[]; actual=0; marcada=null;
  limite=Date.now()+MS; activo=true;
  $("clase").textContent="Licencia de conducir, categoría "+etiquetas[elegido];
  pantalla("examen"); dibujar(); actualizarReloj();
  clearInterval(timer); timer=setInterval(actualizarReloj,250);
}
function imagen(ruta,alt){
  if(typeof ruta!=="string" || !/^Imagenes\/[A-Z]+\/[\w.-]+\.png$/i.test(ruta)) return null;
  const img=el("img"); img.src=ruta; img.alt=alt;
  img.addEventListener("error",()=>img.replaceWith(el("p","Imagen no disponible.","error")));
  return img;
}
function tituloOpcion(q,letra,mostrarImagen){
  const caja=el("span");
  caja.append(el("span",letra+") "+(q.opciones[letra]||"")));
  const img=mostrarImagen && imagen(q.imagenesOpciones?.[letra],"Imagen original de la alternativa "+letra);
  if(img)caja.append(img);
  return caja;
}
function actualizarMarcador(){
  const total=respondidas.filter(Boolean).length;
  const mostrarAciertos=modoRonda==="practica";
  const correctas=mostrarAciertos?conjunto.filter((q,i)=>respondidas[i]===q.respuesta).length:0;
  const dos=n=>String(n).padStart(2,"0");
  const cifras=[["cuenta-pendientes",N-total],["cuenta-correctas",correctas],["cuenta-incorrectas",mostrarAciertos?total-correctas:0]];
  for(const [id,cantidad] of cifras){
    const valor=dos(cantidad);
    if($(id).textContent!==valor)$(id).textContent=valor;
  }
  $("progreso").value=total;
  pintarBolillas();
  pintarHistorial();
}
function textoHistorial(q,respuesta){
  const palabras=obtenerRelleno(q.pregunta,q.opciones[respuesta]);
  if(!palabras)return q.pregunta;
  let i=0;
  return q.pregunta.replace(/_{2,}/g,(hueco,pos,original)=>{
    const anterior=original[pos-1]||"";
    const siguiente=original[pos+hueco.length]||"";
    const palabra=palabras[i++];
    const espacioAntes=/[\p{L}\p{N}]/u.test(anterior)?" ":"";
    const espacioDespues=/[\p{L}\p{N}]/u.test(siguiente)?" ":"";
    return espacioAntes+palabra+espacioDespues;
  });
}
function pintarHistorial(){
  const lista=$("historial-respuestas");
  const desplazamiento=lista.scrollTop;
  const filas=[];
  let filaActual=null;
  for(let i=0;i<conjunto.length;i++){
    const respuesta=respondidas[i];
    if(!respuesta){
      const fila=el("button",null,"historial-fila");
      fila.type="button";
      fila.disabled=true;
      fila.setAttribute("data-estado","pendiente");
      fila.setAttribute("aria-current",i===actual?"step":"false");
      fila.setAttribute("aria-label","Pregunta "+(i+1)+": pendiente");
      fila.append(el("span",String(i+1)+".","historial-numero"));
      filas.push(fila);
      if(i===actual)filaActual=fila;
      continue;
    }
    const q=conjunto[i];
    // Solo en practica se consulta la clave para mostrar el resultado.
    const estado=modoRonda==="examen"?"respondida":respuesta===q.respuesta?"correcta":"incorrecta";
    const fila=el("button",null,"historial-fila");
    fila.type="button";
    fila.disabled=modoRonda==="examen";
    fila.setAttribute("data-estado",estado);
    fila.setAttribute("aria-current",i===actual?"step":"false");
    const numero=el("span",String(i+1)+".","historial-numero");
    const texto=el("span",null,"historial-texto");
    const enunciadoHistorial=textoHistorial(q,respuesta);
    texto.append(el("span",enunciadoHistorial,"historial-enunciado"));
    if(estado==="incorrecta")texto.append(el("span","Correcta: "+q.respuesta,"historial-clave"));
    const circulo=el("span",respuesta,"historial-circulo");
    const detalle=estado==="respondida"?"":estado==="correcta"?". Correcta":". Incorrecta. Correcta: "+q.respuesta;
    fila.setAttribute("aria-label","Pregunta "+(i+1)+". "+enunciadoHistorial+". Respuesta elegida: "+respuesta+detalle);
    fila.title=enunciadoHistorial;
    fila.addEventListener("click",()=>saltarA(i));
    fila.append(numero,texto,circulo);
    filas.push(fila);
    if(i===actual)filaActual=fila;
  }
  lista.replaceChildren(...filas);
  $("historial-vacio").hidden=filas.length!==0;
  lista.scrollTop=desplazamiento;
  if(filaActual){
    const arriba=filaActual.offsetTop;
    const abajo=arriba+filaActual.offsetHeight;
    if(arriba<lista.scrollTop)lista.scrollTop=arriba;
    else if(abajo>lista.scrollTop+lista.clientHeight)lista.scrollTop=abajo-lista.clientHeight;
  }
}
function pintarBolillas(){
  bolillas.forEach((b,i)=>{
    const respuesta=respondidas[i];
    const estado=!respuesta?"pendiente":modoRonda==="examen"?"respondida":respuesta===conjunto[i].respuesta?"correcta":"incorrecta";
    b.disabled=modoRonda==="examen" || !respuesta;
    b.setAttribute("data-estado",estado);
    b.setAttribute("aria-label","Pregunta "+(i+1)+": "+estado);
    b.setAttribute("aria-current",i===actual?"step":"false");
    b.title="Pregunta "+(i+1)+": "+estado;
  });
}
function saltarA(i){
  if(!activo || modoRonda==="examen" || !Number.isInteger(i) || i<0 || i>=conjunto.length || !respondidas[i] || i===actual)return;
  if(Date.now()>=limite){terminar(true);return;}
  if(marcada) respondidas[actual]=marcada;
  actual=i;
  dibujar();
}
function mostrarSiguiente(){
  const boton=$("siguiente");
  if(!activo || boton.disabled)return;
  const rect=boton.getBoundingClientRect();
  if(rect.top>=0 && rect.bottom<=window.innerHeight)return;
  boton.scrollIntoView({
    block:rect.bottom>window.innerHeight?"end":"start",
    inline:"nearest",
    behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"
  });
}
// Completa solo los guiones del enunciado con la alternativa elegida.
function obtenerRelleno(pregunta,opcion){
  const cantidad=(pregunta.match(/_{2,}/g)||[]).length;
  if(!cantidad || typeof opcion!=="string")return null;
  const respuesta=opcion.trim().replace(/\.$/,"");
  if(!respuesta || /^(?:ningun[oa]\b|todas?\s+las\s+alternativas\b|ambas?\s+son\s+correctas\b|la\s+[a-d]\s+y\s+la\s+[a-d]\s+son\s+correctas\b)/i.test(respuesta))return null;
  if(cantidad===1)return [respuesta];
  let partes=respuesta.split(/\s+[-–—]\s+|\s*\/\s*/).map(s=>s.trim());
  if(cantidad===2 && partes.length===1 && /^\d+(?:[.,]\d+)?\s+y\s+\d+(?:[.,]\d+)?$/i.test(respuesta)){
    partes=respuesta.split(/\s+y\s+/i);
  }
  return partes.length===cantidad && partes.every(Boolean)?partes:null;
}
function pintarEnunciado(q,numero,letra,animar=false,id="enunciado"){
  const enunciado=$(id);
  const prefijo=(numero+1)+".- ";
  const palabras=letra?obtenerRelleno(q.pregunta,q.opciones[letra]):null;
  if(!palabras){
    enunciado.textContent=prefijo+q.pregunta;
    return;
  }
  enunciado.replaceChildren();
  enunciado.append(prefijo);
  let i=0;
  for(const parte of q.pregunta.split(/(_{2,})/)){
    if(/^_{2,}$/.test(parte)){
      const hueco=el("span",palabras[i++],"palabra-rellenada"+(animar?" animar-relleno":""));
      enunciado.append(hueco);
    }else enunciado.append(parte);
  }
}

function iniciarBalotario(categoria){
  const preguntas=bancoRepaso(bancos[categoria]);
  if(!preguntas.length)return;
  clearInterval(timer); activo=false;
  elegido=categoria; modoRonda="balotario";
  preguntasBalotario=preguntas; indiceBalotario=0;
  $("clase-balotario").textContent="Licencia de conducir, categor\u00eda "+etiquetas[categoria];
  pantalla("balotario");
  crearBolillasBalotario();
  dibujarBalotario();
}
function dibujarBalotario(){
  const q=preguntasBalotario[indiceBalotario];
  if(!q)return;
  const clave=!q.revision && typeof q.respuesta==="string" && Object.hasOwn(q.opciones,q.respuesta)?q.respuesta:null;
  const tema=q.subtema || q.tema;
  $("tema-balotario").textContent=tema?"Tema: "+tema:"Pregunta de conocimientos";
  pintarEnunciado(q,indiceBalotario,clave,false,"enunciado-balotario");
  const figura=imagen(q.imagen,"Figura original del enunciado");
  $("dibujo-balotario").replaceChildren(...(figura?[figura]:[]));
  const opciones=$("opciones-balotario"); opciones.replaceChildren();
  for(const letra of Object.keys(q.opciones).sort()){
    const fila=el("label",null,"opcion");
    const radio=el("input"); radio.type="radio"; radio.name="opcion-balotario";
    radio.checked=letra===clave; radio.disabled=true;
    if(letra===clave)fila.setAttribute("data-feedback","correcta");
    fila.append(radio,tituloOpcion(q,letra,true)); opciones.append(fila);
  }
  $("clave-balotario").hidden=Boolean(clave);
  $("contador-balotario").textContent="Pregunta "+(indiceBalotario+1)+" de "+preguntasBalotario.length;
  pintarBolillasBalotario();
  $("progreso-balotario").max=preguntasBalotario.length;
  $("progreso-balotario").value=indiceBalotario+1;
  $("anterior-balotario").disabled=indiceBalotario===0;
  $("siguiente-balotario").disabled=indiceBalotario===preguntasBalotario.length-1;
  $("enunciado-balotario").focus();
}


let bolillasBalotario=[], visitasBalotario=new Set();
function crearBolillasBalotario(){
  const mapa=$("bolillas-balotario");
  mapa.replaceChildren();
  mapa.scrollTop=0;
  bolillasBalotario=[];
  visitasBalotario=new Set();
  for(let i=0;i<preguntasBalotario.length;i++){
    const boton=el("button",String(i+1),"bolilla");
    boton.type="button";
    boton.setAttribute("aria-label","Ir a pregunta "+(i+1));
    boton.addEventListener("click",()=>irPreguntaBalotario(i+1));
    bolillasBalotario.push(boton); mapa.append(boton);
  }
}
function pintarBolillasBalotario(){
  visitasBalotario.add(indiceBalotario);
  for(let i=0;i<bolillasBalotario.length;i++){
    const boton=bolillasBalotario[i];
    boton.setAttribute("data-estado",visitasBalotario.has(i)?"visitada":"pendiente");
    boton.setAttribute("aria-current",i===indiceBalotario?"step":"false");
  }
  const mapa=$("bolillas-balotario"), boton=bolillasBalotario[indiceBalotario];
  if(!boton)return;
  const arriba=boton.offsetTop, abajo=arriba+boton.offsetHeight;
  if(arriba<mapa.scrollTop)mapa.scrollTop=Math.max(0,arriba-6);
  else if(abajo>mapa.scrollTop+mapa.clientHeight)mapa.scrollTop=abajo-mapa.clientHeight+6;
}
function irPreguntaBalotario(numero){
  if($("balotario").hidden || !Number.isInteger(numero) || numero<1 || numero>preguntasBalotario.length)return;
  indiceBalotario=numero-1;
  dibujarBalotario();
}
function moverBalotario(direccion){
  irPreguntaBalotario(indiceBalotario+direccion+1);
}
function dibujar(){
  const q=conjunto[actual]; marcada=respondidas[actual] ?? null;
  $("anterior").disabled=modoRonda==="examen" || actual===0; $("siguiente").disabled=!marcada;
  const temaVisible=q.subtema || q.tema;
  $("tema").textContent=temaVisible?"Tema: "+temaVisible:"Pregunta de conocimientos";
  pintarEnunciado(q,actual,marcada);
  const fig=imagen(q.imagen,"Figura original del enunciado");
  $("dibujo").replaceChildren(...(fig?[fig]:[]));
  const opciones=$("opciones"); opciones.replaceChildren();
  function resaltarAlternativas(){
    if(modoRonda!=="practica" || !marcada)return;
    for(const fila of opciones.querySelectorAll("label.opcion")){
      const letra=fila.querySelector("input").value;
      if(letra===q.respuesta)fila.setAttribute("data-feedback","correcta");
      else if(letra===marcada)fila.setAttribute("data-feedback","incorrecta");
      else fila.removeAttribute("data-feedback");
    }
  }
  for(const letra of Object.keys(q.opciones).sort()){
    const etiqueta=el("label",null,"opcion"), radio=el("input");
    radio.type="radio"; radio.name="opcion"; radio.value=letra; radio.checked=letra===marcada;
    radio.disabled=modoRonda==="examen" && Boolean(marcada);
    radio.addEventListener("change",()=>{
      if(!activo)return;
      if(Date.now()>=limite){terminar(true);return;}
      if(modoRonda==="examen" && respondidas[actual]){
        for(const opcion of opciones.querySelectorAll("input[type=radio]"))opcion.checked=opcion.value===respondidas[actual];
        return;
      }
      marcada=letra; respondidas[actual]=letra;
      pintarEnunciado(q,actual,marcada,true);
      $("siguiente").disabled=false;
      if(modoRonda==="examen"){
        for(const opcion of opciones.querySelectorAll("input[type=radio]"))opcion.disabled=true;
        $("siguiente").focus({preventScroll:true});
      }
      resaltarAlternativas();
      actualizarMarcador();
      mostrarSiguiente();
    });
    const caja=tituloOpcion(q,letra,true);
    etiqueta.append(radio,caja); opciones.append(etiqueta);
  }
  resaltarAlternativas();
  $("contador").textContent="Pregunta "+(actual+1)+" de "+N;
  actualizarMarcador();
  $("siguiente").textContent=actual+1===N?"Ver resultado ➜":"Siguiente ➜";
  $("enunciado").focus();
}
function retroceder(){
  if(!activo || modoRonda==="examen" || actual===0)return;
  if(Date.now()>=limite){terminar(true);return;}
  if(marcada)respondidas[actual]=marcada;
  actual--;
  dibujar();
}
function avanzar(){
  if(!activo || !marcada)return;
  if(Date.now()>=limite){terminar(true);return;}
  respondidas[actual]=marcada; actual++;
  if(actual===N) terminar(false); else dibujar();
}
function terminar(tiempoAgotado){
  if(!activo) return;
  activo=false; clearInterval(timer);
  if(tiempoAgotado && marcada) respondidas[actual]=marcada;
  const total=conjunto.filter((q,i)=>respondidas[i]===q.respuesta).length;
  $("nota").textContent=(total>=AC?"Aprobado":"No aprobado")+": "+total+" de "+N;
  $("nota").className=total>=AC?"correcta":"incorrecta";
  const mensaje=$("mensaje-resultado");
  mensaje.setAttribute("data-estado",total>=AC?"aprobado":"no-aprobado");
  const nombre=nombreRonda || "Postulante";
  mensaje.textContent=total>=AC
    ?"\u00a1Felicitaciones, "+nombre+"! Aprobaste el simulacro. \u00a1Sigue as\u00ed!"
    :"\u00a1\u00c1nimo, "+nombre+"! No te rindas. Revisa tus respuestas y vuelve a intentarlo. Cada pr\u00e1ctica te acerca a tu licencia.";
  $("resumen").textContent=(tiempoAgotado?"Se agotó el tiempo. ":"")+respondidas.filter(Boolean).length+" respondidas. El mínimo para aprobar es "+AC+".";
  const zona=$("revision"); zona.replaceChildren(el("h2","Revisión de respuestas"));
  conjunto.forEach((q,i)=>{
    const elegida=respondidas[i];
    const estado=!elegida?"Sin responder":elegida===q.respuesta?"Correcta":"Incorrecta";
    const tono=!elegida?"revision-pendiente":elegida===q.respuesta?"correcta":"incorrecta";
    const panel=el("details",null,"revision-pregunta");
    panel.open=true;
    const encabezado=el("summary");
    encabezado.append(el("span","Pregunta "+(i+1)+" de "+N,"revision-numero"),
      el("strong",estado,"revision-estado "+tono));
    const cuerpo=el("div",null,"revision-contenido");
    cuerpo.append(el("p",q.pregunta,"revision-enunciado"));
    const figura=imagen(q.imagen,"Figura original del enunciado");
    if(figura)cuerpo.append(figura);
    function linea(titulo,letra,clase){
      const bloque=el("div",null,"revision-fila "+clase);
      bloque.append(el("strong",titulo,"revision-etiqueta"),
        letra?tituloOpcion(q,letra,true):el("span","No marcaste ninguna alternativa."));
      return bloque;
    }
    cuerpo.append(linea("Respuesta elegida",elegida,tono));
    if(elegida!==q.respuesta)cuerpo.append(linea("Respuesta correcta",q.respuesta,"correcta"));
    if(q.fundamento)cuerpo.append(el("p","Fundamento: "+q.fundamento,"revision-fundamento"));
    panel.append(encabezado,cuerpo); zona.append(panel);
  });
  pantalla("resultado"); $("nota").focus();
}
$("nombre-postulante").addEventListener("input",saludoPostulante);
saludoPostulante();
$("inicio").addEventListener("click",()=>{if(!activo || window.confirm("¿Salir del intento actual y volver al inicio?"))verPortada();});
$("repetir").addEventListener("click",()=>aviso(elegido));
$("cancelar").addEventListener("click",()=>$("aviso").close());
$("modo-practica").addEventListener("change",()=>{if($("modo-practica").checked)elegirModo("practica");});
$("modo-examen").addEventListener("change",()=>{if($("modo-examen").checked)elegirModo("examen");});
$("modo-balotario").addEventListener("change",()=>{if($("modo-balotario").checked)elegirModo("balotario");});
$("anterior-balotario").addEventListener("click",()=>moverBalotario(-1));
$("siguiente-balotario").addEventListener("click",()=>moverBalotario(1));

$("continuar-modo").addEventListener("click",continuarModo);
$("comenzar").addEventListener("click",comenzar);
$("nombre-aviso").addEventListener("input",()=>{
  $("comenzar").disabled=!$("nombre-aviso").value.trim();
});
$("nombre-aviso").addEventListener("keydown",e=>{
  if(e.key==="Enter"){
    e.preventDefault();
    if(!$("comenzar").disabled)comenzar();
  }
});
$("anterior").addEventListener("click",retroceder);
$("siguiente").addEventListener("click",avanzar);
function ajustarTexto(direccion){
  indiceTexto=Math.max(0,Math.min(tamanosTexto.length-1,indiceTexto+direccion));
  const nivel=tamanosTexto[indiceTexto];
  $("contenido").setAttribute("data-texto",String(nivel));
  $("agrandar").disabled=indiceTexto===tamanosTexto.length-1;
  $("achicar").disabled=indiceTexto===0;
  $("estado-tamano").textContent="Tamaño del texto: "+nivel+"%.";
}
$("agrandar").addEventListener("click",()=>ajustarTexto(1));
$("achicar").addEventListener("click",()=>ajustarTexto(-1));
$("reiniciar").addEventListener("click",()=>{
  if(!activo || modoRonda!=="practica")return;
  if(window.confirm("Se borrarán tus respuestas y el reloj volverá a 40 minutos. ¿Reiniciar este examen?")) iniciarRonda(conjunto);
});
document.addEventListener("keydown",e=>{
  if(!activo || e.altKey || e.ctrlKey || e.metaKey || e.repeat || e.target.closest && e.target.closest("#tema-visual"))return;
  if(e.key==="Enter" && marcada && e.target.tagName!=="BUTTON"){e.preventDefault();avanzar();return;}
  if(modoRonda==="examen" && marcada)return;
  const tecla=e.key.toUpperCase();
  const letra=/^[1-4]$/.test(tecla)?"ABCD"[Number(tecla)-1]:tecla;
  if(!/^[A-D]$/.test(letra))return;
  const radio=[...$("opciones").querySelectorAll("input")].find(x=>x.value===letra);
  if(radio){e.preventDefault();radio.click();}
});
for(let i=0;i<N;i++){
  const b=el("button",String(i+1),"bolilla");
  b.type="button"; b.disabled=true;
  b.addEventListener("click",()=>saltarA(i));
  bolillas.push(b);
  $("bolillas").append(b);
}
let habilitadas=0;
const grupos = [
  ["categorias-a", ["AI","AIIA","AIIB","AIIIA","AIIIB","AIIIC"]],
  ["categorias-b", ["BIIA","BIIB","BIIC"]]
];
for (const [fila, ids] of grupos) {
  for (const id of ids) {
    const nombre=etiquetas[id], n=validas(bancos[id]).length;
    const b=el("button",nombre,"azul");
    b.type="button"; b.disabled=true;
    botonesCategoria.push({boton:b,n,total:bancoRepaso(bancos[id]).length});
    b.setAttribute("aria-label","Categoría "+nombre);
    
    if(n>=N) habilitadas++;
    b.addEventListener("click",()=>aviso(id));
    $(fila).append(b);
  }
}
limpiarModo();
if (habilitadas!==Object.keys(etiquetas).length) {
  $("carga").textContent="No se cargaron todos los bancos. Comprueba que la carpeta Preguntas esté completa.";
  $("carga").hidden=false;
}

function actualizarPantallaCompleta(){
  const completa=Boolean(document.fullscreenElement);
  const boton=$("pantalla-completa");
  boton.setAttribute("aria-pressed",String(completa));
  boton.title=completa?"Salir de pantalla completa":"Activar pantalla completa";
  $("texto-pantalla").textContent=completa?"Salir de pantalla":"Pantalla completa";
}
async function alternarPantallaCompleta(){
  try{
    if(document.fullscreenElement)await document.exitFullscreen();
    else if(document.documentElement.requestFullscreen && document.fullscreenEnabled)await document.documentElement.requestFullscreen();
    else window.alert("Presiona F11 para activar o salir de pantalla completa.");
  }catch(error){
    window.alert("Presiona F11 para activar o salir de pantalla completa.");
  }
}
$("pantalla-completa").addEventListener("click",alternarPantallaCompleta);
document.addEventListener("fullscreenchange",actualizarPantallaCompleta);
actualizarPantallaCompleta();


/* El tema visual es independiente del estado y del reloj del simulacro. */
const CLAVE_TEMA_VISUAL = "perucars.temaVisual";
function aplicarTemaVisual(tema, guardar = false){
  const oscuro = tema === "oscuro" || tema === "ano-nuevo";
  const elegidoTema = oscuro ? "oscuro" : "claro";
  document.documentElement.dataset.tema = elegidoTema;
  $("icono-tema").textContent = oscuro ? "\u2600" : "\u263e";
  $("texto-tema").textContent = oscuro ? "Modo claro" : "Modo oscuro";
  $("tema-visual").title = oscuro ? "Activar modo claro" : "Activar modo oscuro";
  if(guardar){
    try { localStorage.setItem(CLAVE_TEMA_VISUAL, elegidoTema); } catch(error) {}
  }
}
let temaGuardado = "claro";
try { temaGuardado = localStorage.getItem(CLAVE_TEMA_VISUAL) || "claro"; } catch(error) {}
aplicarTemaVisual(temaGuardado);
$("tema-visual").addEventListener("click", () => aplicarTemaVisual(
  document.documentElement.dataset.tema === "oscuro" ? "claro" : "oscuro", true
));
