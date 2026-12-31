import { EDIFICIOS, SINERGIAS, type IdEdificio } from "../gestion/config.ts";
import type { Textos, Voz } from "./idioma.ts";

const FEMENINOS: IdEdificio[] = ["herreria", "torre", "academia-militar", "catedral", "biblioteca", "orden-de-paladines", "necropolis", "fundicion-infernal", "mina", "forja-volcanica"];
const ella = (id: IdEdificio) => FEMENINOS.includes(id);
const nombre = (id: IdEdificio) => EDIFICIOS[id].nombre;
const el = (id: IdEdificio) => `${ella(id) ? "la" : "el"} ${nombre(id)}`;
const El = (id: IdEdificio) => `${ella(id) ? "La" : "El"} ${nombre(id)}`;
const del = (id: IdEdificio) => (ella(id) ? `de la ${nombre(id)}` : `del ${nombre(id)}`);
const lo = (id: IdEdificio) => (ella(id) ? "la" : "lo");
const NUMEROS = ["cero", "un", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce", "trece", "catorce", "quince", "dieciséis", "diecisiete", "dieciocho", "diecinueve", "veinte"];
const numero = (n: number) => NUMEROS[n] ?? "más de veinte";
const Numero = (n: number) => numero(n)[0].toUpperCase() + numero(n).slice(1);
const veces = (n: number) => (n === 1 ? "una vez" : `${numero(n)} veces`);
const Veces = (n: number) => veces(n)[0].toUpperCase() + veces(n).slice(1);

/** El heroe: gano porque es el mejor, y quiere que conste. */
const orgulloso: Voz = {
  apertura: [
    (_, { yo }) => `Soy ${yo}, y esta tierra sigue en pie porque yo no me arrodillé.`,
    (_, { yo }) => `Escribo con la espada todavía tibia. Me llamo ${yo} y gané, como dije que iba a ganar.`,
    (_, { yo }) => `Dirán que fue suerte. Yo, ${yo}, estuve ahí, y a la suerte no la vi en ninguna batalla.`,
    (_, { yo, rival }) => `Que tallen bien mi nombre: ${yo}. El de ${rival} ya está en la piedra.`,
  ],
  disputado: [
    (m) => `${Veces(m.veces)} cambió de manos ${el(m.edificio)} de ${m.zona}. Al final entendieron de quién era.`,
    (m, { rival }) => `Por ${el(m.edificio)} de ${m.zona} peleamos hasta gastar el camino. ${Veces(m.veces)} cambió de dueño, y ${rival} nunca entendió que yo siempre vuelvo.`,
    (m) => `En ${m.zona} todavía discuten a quién pertenece ${el(m.edificio)}. Cambió de manos ${veces(m.veces)}. Yo ya no discuto.`,
    (m) => `${El(m.edificio)} de ${m.zona} vio ondear los dos estandartes y cambió de dueño ${veces(m.veces)}. El mío le quedaba mejor.`,
  ],
  conquista: [
    (m, { rival }) => `Entré por la puerta principal ${del(m.edificio)}, en ${m.zona}. ${rival} había puesto años en levantar${lo(m.edificio)}; yo puse una mañana.`,
    (m, { rival }) => `Le quité ${el(m.edificio)} de ${m.zona} a ${rival}. No hizo falta quemar nada: alcanzó con que me vieran llegar.`,
    (m) => `${El(m.edificio)} de ${m.zona} estaba en malas manos. Me ocupé personalmente.`,
    (m) => `Cuando subí mi estandarte sobre ${el(m.edificio)} de ${m.zona}, hasta los que habían peleado en mi contra miraron para arriba.`,
  ],
  perdida: [
    (m) => `Perdí ${el(m.edificio)} de ${m.zona}. Lo escribo porque no necesito esconderlo: miren quién está contando la historia.`,
    (m, { rival }) => `${rival} me sacó ${el(m.edificio)} en ${m.zona}. Fue su mejor día. Tuvo uno.`,
    (m) => `Me arrancaron ${el(m.edificio)} de ${m.zona} y esa noche no dormí. A la mañana siguiente ya sabía cómo iba a terminar todo.`,
  ],
  destruccion: [
    (m) => `De ${el(m.edificio)} de ${m.zona} no dejé una piedra. Hay cosas que no se conquistan, se corrigen.`,
    (m, { rival }) => `${rival} estaba orgulloso ${del(m.edificio)} de ${m.zona}. El orgullo hay que poder sostenerlo.`,
    (m) => `Derribé ${el(m.edificio)} de ${m.zona} a plena luz, para que nadie dijera después que lo hice a escondidas.`,
  ],
  arrasado: [
    (m, { rival }) => `${rival} redujo a escombros ${el(m.edificio)} de ${m.zona}. Creyó que con las paredes caía yo.`,
    (m) => `Vi arder ${el(m.edificio)} de ${m.zona}. Conté las piedras, una por una, y las cobré todas.`,
    (m) => `En ${m.zona} hubo ${ella(m.edificio) ? "una" : "un"} ${nombre(m.edificio)} con mi nombre en la entrada. Lo destruyeron. Mi nombre, como ven, sigue acá.`,
  ],
  hazania: [
    (m) => `En ${m.zona} nos superaban por mucho. Fueron ellos los que tuvieron que explicarlo después.`,
    (m) => `Con un puñado de los míos gané en ${m.zona} contra muchos más. No pedí refuerzos. Nunca los pido.`,
    (m) => `Me dijeron que en ${m.zona} éramos pocos. Éramos los que hacían falta.`,
  ],
  derrota: [
    (m) => `En ${m.zona} me vencieron. Una vez. Anoten el lugar, porque no hay otro.`,
    (m) => `No todos volvieron de ${m.zona}. Fue mi orden y es mi peso. No voy a culpar al terreno.`,
    (m) => `${m.zona} me enseñó algo que ya creía saber. No necesité una segunda lección.`,
  ],
  resistencia: [
    (m, { rival }) => `${rival} mandó a los suyos contra ${el(m.edificio)} de ${m.zona}. Los míos ni siquiera cerraron la puerta.`,
    (m) => `${El(m.edificio)} de ${m.zona} aguantó sin mí. Eso es lo que pasa cuando se construye como construyo yo.`,
    (m) => `Quisieron ${el(m.edificio)} de ${m.zona}. Se llevaron la vista, que desde ahí es muy buena.`,
  ],
  sinergia: [
    (m) => `En ${m.zona} descubrí lo que ahora llaman ${SINERGIAS[m.id].nombre}. Otros habían tenido las mismas piedras. Ninguno las había puesto juntas.`,
    (m) => `${SINERGIAS[m.id].nombre}: así bauticé lo que nació en ${m.zona}. Lo van a enseñar durante siglos y ojalá recuerden a quién se le ocurrió.`,
    (m) => `No todo fue espada. En ${m.zona} encontré ${SINERGIAS[m.id].nombre}, y desde ese día el mundo me quedó un poco más chico.`,
  ],
  ruina: [
    (m) => `En ${m.zona} quedaban las ruinas ${del(m.edificio)}, de una era anterior. Las volví a levantar. Alguien tenía que terminar el trabajo.`,
    (m) => `Reconstruí ${el(m.edificio)} de ${m.zona} sobre los escombros de otros. Ellos ${lo(m.edificio)} soñaron; yo ${lo(m.edificio)} dejé en pie.`,
    (m) => `Los goblins dormían sobre lo que quedaba ${del(m.edificio)}, en ${m.zona}. Los desperté y ${lo(m.edificio)} levanté de nuevo, como en los tiempos de antes. Mejor, diría.`,
  ],
  cumbre: [
    (m) => `${El(m.edificio)} de ${m.zona} llegó tan alto que ya no quedó nada por agregarle. Conozco la sensación.`,
    (m) => `Nadie había visto algo como ${el(m.edificio)} de ${m.zona}. Yo sí: ${lo(m.edificio)} había imaginado así desde el primer día.`,
    (m) => `Cuando terminé ${el(m.edificio)} de ${m.zona}, los maestros guardaron sus herramientas. No había nada más que enseñarles a las piedras.`,
  ],
  goblins: [
    (m) => `${Numero(m.cuantos)} campamentos goblins limpié. Dejé de contar cuando empezaron a irse solos.`,
    (m) => `Los goblins tenían estas tierras por suyas. ${Numero(m.cuantos)} veces les expliqué que no.`,
    (m) => `Antes que contra nadie, peleé contra los goblins: ${numero(m.cuantos)} campamentos. Fue un buen calentamiento.`,
  ],
  quietud: [
    (_, { rival }) => `No desenvainé en toda la era. Dejé que ${rival} se cansara de correr y lo esperé donde tenía que terminar.`,
    () => `Me acusaron de no moverme. La montaña tampoco se mueve, y nadie la acusa de cobarde.`,
    () => `Toda una era me guardé para un solo día. Con uno me alcanzó.`,
  ],
  aplastante: [
    (m, { rival }) => `La batalla final fue en ${m.zona} y duró poco. ${rival} merecía un rival peor.`,
    (m) => `En ${m.zona} se terminó todo antes de que el sol cambiara de lado. Casi no perdí hombres. Casi me dio pena.`,
    (m, { rival }) => `${rival} trajo a ${m.zona} todo lo que tenía. Yo no necesité usar todo lo mío.`,
  ],
  pareja: [
    (m, { rival }) => `En ${m.zona} quedamos muy pocos de pie. Durante un rato largo, ${rival} y yo fuimos iguales. Después no.`,
    (m) => `No voy a mentir sobre ${m.zona}: estuve a un paso de ser yo el que está bajo esta piedra. Ese paso lo di yo.`,
    (m) => `Gané en ${m.zona} con lo último que me quedaba. A los que cayeron ahí les debo la voz con la que cuento esto.`,
  ],
  final: [
    (m, { rival }) => `Nos encontramos en ${m.zona}, como tenía que ser. ${rival} peleó bien. Yo peleé mejor.`,
    (m) => `En ${m.zona} se decidió la era. La decidí yo.`,
    (m, { rival }) => `El último día fue en ${m.zona}. Miré a ${rival} a los ojos antes de empezar, y creo que ahí ya lo supo.`,
  ],
  epitafioMenor: [
    (_, { rival }) => `Acá descansa ${rival}. Le dejo esta piedra porque alguien tenía que acordarse de él.`,
    (_, { rival }) => `De ${rival} no hay mucho más que decir. Que estuvo, y que me enfrentó. No es poco.`,
    (_, { rival }) => `${rival} no fue el más fuerte, pero vino igual. Eso se lo reconozco.`,
  ],
  epitafio: [
    (_, { rival }) => `Acá yace ${rival}. Fue un enemigo digno, y yo no uso esa palabra seguido.`,
    (_, { rival }) => `Hice poner la piedra de ${rival} donde le da el sol. Se lo ganó.`,
    (_, { rival }) => `Si alguien pregunta por ${rival}, díganle que hizo falta alguien como yo.`,
  ],
  epitafioGrande: [
    (_, { rival }) => `${rival} era inmenso. Lo digo sin que me cueste, porque así se entiende el tamaño de quien lo venció.`,
    (_, { rival }) => `Nunca voy a tener otro rival como ${rival}. Es lo único que lamento de haber ganado.`,
    (_, { rival }) => `Medio mundo era de ${rival} cuando cayó. Inclinen la cabeza ante su tumba. Yo lo hice, una vez y sin testigos.`,
  ],
};

/** El villano: disfruta lo que hizo y no levanta la voz. */
const cruel: Voz = {
  apertura: [
    (_, { yo, rival }) => `Me llamo ${yo}. ${rival} también tenía un nombre, y lo repitió hasta el final.`,
    (_, { rival }) => `Pidieron un héroe y les mandaron a ${rival}. Se los devolví en silencio.`,
    (_, { yo }) => `No escribo para que me perdonen. Escribo para que sepan a quién temerle: ${yo}.`,
    (_, { yo, rival }) => `Esta piedra es un regalo mío. ${rival} puso el cuerpo; yo, ${yo}, las palabras.`,
  ],
  disputado: [
    (m) => `${El(m.edificio)} de ${m.zona} cambió de dueño ${veces(m.veces)}. Me gustaba devolverles la esperanza, para tener algo que quitarles después.`,
    (m, { rival }) => `${Veces(m.veces)} pasó de mano en mano ${el(m.edificio)} de ${m.zona}. ${rival} creía que era una guerra. Era un juego, y era mío.`,
    (m) => `En ${m.zona} ya no lavan las escaleras ${del(m.edificio)}. ${Veces(m.veces)} cambió de estandarte, y aprendieron que no valía la pena.`,
  ],
  conquista: [
    (m, { rival }) => `Tomé ${el(m.edificio)} de ${m.zona} sin romper nada. Quería que ${rival} pudiera reconocer${lo(m.edificio)} desde lejos.`,
    (m) => `En ${el(m.edificio)} de ${m.zona} me dejaron las luces encendidas. Qué amables. Me quedé.`,
    (m) => `Los que cuidaban ${el(m.edificio)} de ${m.zona} pidieron clemencia. Les pregunté qué era.`,
    (m, { rival }) => `Lo mejor que construyó ${rival} fue ${el(m.edificio)} de ${m.zona}. Lo sé porque viví ahí.`,
  ],
  perdida: [
    (m, { rival }) => `Me quitaron ${el(m.edificio)} de ${m.zona}. Dejé que ${rival} festejara. La gente que festeja duerme profundo.`,
    (m) => `Perdí ${el(m.edificio)} de ${m.zona} y anoté los nombres de todos los que entraron. La lista ya está tachada.`,
    (m, { rival }) => `${rival} se llevó ${el(m.edificio)} de ${m.zona}. Se lo cobré después, y con intereses.`,
  ],
  destruccion: [
    (m) => `${El(m.edificio)} de ${m.zona} hizo un ruido hermoso al caer. Pedí que nadie hablara mientras duraba.`,
    (m, { rival }) => `Podría haberme quedado con ${el(m.edificio)} de ${m.zona}. Preferí que ${rival} mirara el humo.`,
    (m) => `No necesitaba destruir ${el(m.edificio)} de ${m.zona}. Por eso lo disfruté tanto.`,
  ],
  arrasado: [
    (m, { rival }) => `${rival} derribó ${el(m.edificio)} de ${m.zona}. Por un momento nos parecimos. Se lo dije antes del final y no le gustó.`,
    (m) => `De mi obra en ${m.zona}, ${el(m.edificio)}, dejaron cenizas. Las guardé. Se las devolví a su dueño.`,
    (m) => `Destruyeron ${el(m.edificio)} de ${m.zona} y cantaron toda la noche. Memoricé la canción.`,
  ],
  hazania: [
    (m) => `En ${m.zona} eran muchos más que los míos. El miedo, en cambio, lo tenían todo ellos.`,
    (m) => `Mandé a pocos a ${m.zona}. No quería que la victoria pareciera un esfuerzo.`,
    (m) => `Con un puñado de los míos bastó en ${m.zona}. Los demás se quedaron con ganas, y eso también sirve.`,
  ],
  derrota: [
    (m) => `En ${m.zona} mis tropas fallaron. No volvieron a fallar. No volvieron, mejor dicho.`,
    (m) => `Me vencieron en ${m.zona}. Todavía me pregunto si llegaron a disfrutarlo. Tuvieron tan poco tiempo.`,
    (m) => `Dejé a los míos en ${m.zona} y no fui a buscarlos. Una derrota también enseña a los que miran.`,
  ],
  resistencia: [
    (m, { rival }) => `${rival} mandó a los suyos contra ${el(m.edificio)} de ${m.zona}. Le devolví los cascos, limpios y en orden.`,
    (m) => `Vinieron por ${el(m.edificio)} de ${m.zona} cantando. Se fueron callados. Los que se fueron.`,
    (m) => `Quisieron ${el(m.edificio)} de ${m.zona}. Los dejé acercarse lo suficiente como para tocar la puerta.`,
  ],
  sinergia: [
    (m) => `En ${m.zona} encontré ${SINERGIAS[m.id].nombre}. No voy a contar en quién lo probé primero.`,
    (m) => `${SINERGIAS[m.id].nombre}. Suena casi inocente. En ${m.zona} todavía bajan la voz cuando alguien lo menciona.`,
    (m) => `Algunas cosas mejoran cuando se las obliga a estar juntas. En ${m.zona} lo llamaron ${SINERGIAS[m.id].nombre}.`,
  ],
  ruina: [
    (m) => `En ${m.zona} había ruinas de una era que nadie quería recordar. Levanté otra vez ${el(m.edificio)}. Ahora se acuerdan.`,
    (m) => `Reconstruí ${el(m.edificio)} de ${m.zona} piedra por piedra. Los muertos de antes no se quejaron. Los de ahora, un poco.`,
    (m) => `Otros dejaron morir ${el(m.edificio)} de ${m.zona}. Yo no dejo que nada muera antes de que me sirva.`,
  ],
  cumbre: [
    (m) => `${El(m.edificio)} de ${m.zona} da sombra a todo el valle. Fue a propósito: quería que se acordaran de mí también de día.`,
    (m) => `Terminé ${el(m.edificio)} de ${m.zona}. Pregunté cuántos habían caído de los andamios y nadie supo decirme. Hermosa obra.`,
    (m) => `Tan alto llegó ${el(m.edificio)} de ${m.zona} que desde arriba no se oye a nadie pedir nada.`,
  ],
  goblins: [
    (m) => `Pasé por ${numero(m.cuantos)} campamentos goblins. Son criaturas simples: gritan una sola vez.`,
    (m) => `Los goblins me ofrecieron un trato. ${Numero(m.cuantos)} campamentos después, no quedaba con quién firmarlo.`,
    (m) => `Empecé con los goblins, ${numero(m.cuantos)} campamentos. Hay que afilar el cuchillo en algo.`,
  ],
  quietud: [
    (_, { rival }) => `No ataqué a nadie en toda la era. ${rival} pasó cada noche preguntándose cuándo. Eso fue lo mejor.`,
    () => `Me quedé quieto y dejé que el miedo caminara por mí. Llega a todos lados y no come.`,
    () => `Dicen que no hice nada. Es cierto. Esperé, y nadie espera como yo.`,
  ],
  aplastante: [
    (m, { rival }) => `En ${m.zona} terminó demasiado rápido. Le había prometido a ${rival} algo más largo.`,
    (m, { rival }) => `${rival} llegó a ${m.zona} con un discurso preparado. No alcanzó a decirlo.`,
    (m) => `Lo de ${m.zona} no fue una batalla. Pero algo hay que escribir en los libros.`,
  ],
  pareja: [
    (m, { rival }) => `En ${m.zona} sangré. ${rival} alcanzó a verlo y sonrió. Le dejé esa sonrisa; fue lo último que tuvo.`,
    (m) => `En ${m.zona} casi me vencen. No se lo conté a nadie. Los que lo vieron tampoco.`,
    (m, { rival }) => `Quedé en pie en ${m.zona} rodeado de los míos, caídos. ${rival} me los costó a todos. Los reemplacé en una semana.`,
  ],
  final: [
    (m, { rival }) => `El último día fue en ${m.zona}. ${rival} pidió que fuera rápido. No soy de cumplir pedidos.`,
    (m, { rival }) => `Esperé a ${rival} en ${m.zona}. Llegó puntual a su propio entierro.`,
    (m) => `${m.zona} huele distinto desde ese día. Dicen que se va a ir. Espero que no.`,
  ],
  epitafioMenor: [
    (_, { rival }) => `Acá está ${rival}. Tuve que preguntar cómo se escribía.`,
    (_, { rival }) => `Le puse una tumba a ${rival} para que alguien, alguna vez, pregunte quién era.`,
    (_, { rival }) => `${rival} murió convencido de que importaba. No tuve corazón para corregirlo. No tengo, en general.`,
  ],
  epitafio: [
    (_, { rival }) => `Acá yace ${rival}. A veces vengo a contarle cómo sigue todo. Escucha mejor que antes.`,
    (_, { rival }) => `${rival} tenía a muchos que lo querían. Los reconozco: son los que no traen flores cuando estoy mirando.`,
    (_, { rival }) => `Enterré a ${rival} con su espada. Si vuelve, quiero que sea entretenido.`,
  ],
  epitafioGrande: [
    (_, { rival }) => `${rival} casi se queda con todo. Voy a extrañarlo. Romper cosas pequeñas no es lo mismo.`,
    (_, { rival }) => `Hice grande la tumba de ${rival}. Tiene que verse desde lejos, para que los próximos lo piensen dos veces.`,
    (_, { rival }) => `Medio mundo lloró a ${rival}. Lo oí desde mi ventana. La dejé abierta toda la noche.`,
  ],
};

const personaje = { heroe: "Héroe", villano: "Villano" };
const es: Textos = {
  voces: { orgulloso, cruel },
  poder: ["Apenas una sombra", "Digno de recordar", "Temible", "Formidable", "Leyenda"],
  tumbas: {
    titulo: (zona) => `Caídos en ${zona}`,
    vacio: "Todavía nadie cayó en esta tierra. La piedra espera.",
    caidos: (n) => (n === 1 ? "1 caído" : `${n} caídos`),
    epoca: (p, era) => `${personaje[p]} de la era ${era}`,
    llego: (lugares, pr) => `Llegó a su última batalla con ${lugares === 1 ? "1 edificio" : `${lugares} edificios`} y ${pr} PR.`,
    firma: (n, era) => `${n}, vencedor de la era ${era}`,
    verBatalla: "Ver su última batalla",
    otraVersion: "El combate cambió desde entonces y ya no saldría igual",
    volver: "Volver",
    cerrar: "Cerrar",
  },
};
export default es;
