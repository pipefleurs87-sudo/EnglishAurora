/* ============================================================================
   EnglishAngel / English Aurora — Minimal Pairs & Articulatory Mouth Guide
   (js/ea-pares-minimos.js)
   Aligned with PHONEMES_DB sagittal coordinates & Spanish L1 transfer traps.
   Works in Browser (window.EAParesMinimos) and Node (module.exports).
   ============================================================================ */
(function (root) {
  'use strict';

  var MINIMAL_PAIRS_DB = [
    {
      id: 'i-tense-lax',
      title: '/iː/ tensa larga  vs  /ɪ/ corta relajada',
      phonemeA: '/iː/',
      phonemeB: '/ɪ/',
      trap_es: 'El español solo tiene una /i/. Si dices "ship", "live" o "rich" con /iː/ larga, cambias por completo el significado.',
      mouthA: {
        label: 'Tensa · sonrisa ligera',
        voiced: true,
        tongue: 'M 125,210 Q 140,150 170,140 Q 200,160 220,225 Z',
        velum: 'M 200,120 Q 215,125 220,135',
        cue_es: 'Lengua alta hacia el paladar duro, mandíbula casi cerrada y labios estirados en sonrisa.'
      },
      mouthB: {
        label: 'Relajada · breve',
        voiced: true,
        tongue: 'M 125,210 Q 145,165 175,160 Q 205,175 220,225 Z',
        velum: 'M 200,120 Q 215,125 220,135',
        cue_es: 'Relaja lengua y labios por completo; suena breve, a medio camino entre "i" y "e".'
      },
      pairs: [
        { a: 'sheep', ipaA: '/ʃiːp/', esA: 'oveja', b: 'ship', ipaB: '/ʃɪp/', esB: 'barco' },
        { a: 'leave', ipaA: '/liːv/', esA: 'irse', b: 'live', ipaB: '/lɪv/', esB: 'vivir' },
        { a: 'reach', ipaA: '/riːtʃ/', esA: 'alcanzar', b: 'rich', ipaB: '/rɪtʃ/', esB: 'rico' },
        { a: 'seen', ipaA: '/siːn/', esA: 'visto', b: 'sin', ipaB: '/sɪn/', esB: 'pecado' }
      ],
      words: ['sheep','ship','leave','live','reach','rich','seen','sin','seat','sit','cheap','chip','kitchen','british','people','these','this','chinese','japanese','italy','italian','kingdom','really','different','little','until']
    },
    {
      id: 'u-tense-lax',
      title: '/uː/ larga redondeada  vs  /ʊ/ corta relajada',
      phonemeA: '/uː/',
      phonemeB: '/ʊ/',
      trap_es: 'En "cook", "good" o "would" la vocal NO es la "u" tensa española: es más corta y relajada (/ʊ/).',
      mouthA: {
        label: 'Labios muy redondeados',
        voiced: true,
        tongue: 'M 125,215 Q 160,190 195,140 Q 215,155 220,225 Z',
        velum: 'M 200,120 Q 215,125 220,135',
        cue_es: 'Proyecta los labios hacia adelante en círculo cerrado y eleva la parte trasera de la lengua.'
      },
      mouthB: {
        label: 'Relajada · sin apretar labios',
        voiced: true,
        tongue: 'M 125,215 Q 155,190 185,155 Q 210,170 220,225 Z',
        velum: 'M 200,120 Q 215,125 220,135',
        cue_es: 'Afloja los labios y acorta el sonido (como en "would", "could", "should", "cook").'
      },
      pairs: [
        { a: 'cool', ipaA: '/kuːl/', esA: 'genial / fresco', b: 'cook', ipaB: '/kʊk/', esB: 'cocinar' },
        { a: 'fool', ipaA: '/fuːl/', esA: 'tonto', b: 'full', ipaB: '/fʊl/', esB: 'lleno' },
        { a: 'pool', ipaA: '/puːl/', esA: 'piscina', b: 'pull', ipaB: '/pʊl/', esB: 'jalar' }
      ],
      words: ['cool','cook','fool','full','pool','pull','would','wouldn\'t','could','should','good','book','look','food','studio','student','sooner','knew','beautiful']
    },
    {
      id: 'th-voiceless',
      title: '/θ/ interdental sorda (TH)  vs  /s/ o /t/',
      phonemeA: '/θ/',
      phonemeB: '/s/',
      trap_es: 'Muchos hispanohablantes dicen "sink" o "tink" en vez de "think". Sin lengua entre dientes cambia la palabra.',
      mouthA: {
        label: 'Lengua entre dientes · sin vibrar',
        voiced: false,
        tongue: 'M 112,162 Q 145,172 185,180 Q 210,195 220,225 Z',
        velum: 'M 200,120 Q 215,125 220,135',
        cue_es: 'Asoma la punta de la lengua suavemente entre los dientes y sopla aire continuo sin vibrar la garganta.'
      },
      mouthB: {
        label: 'Lengua detrás de los dientes',
        voiced: false,
        tongue: 'M 126,155 Q 150,168 185,180 Q 210,195 220,225 Z',
        velum: 'M 200,120 Q 215,125 220,135',
        cue_es: 'La lengua se queda atrás de los dientes superiores (eso produce /s/, no /θ/).'
      },
      pairs: [
        { a: 'think', ipaA: '/θɪŋk/', esA: 'pensar', b: 'sink', ipaB: '/sɪŋk/', esB: 'lavabo / hundirse' },
        { a: 'three', ipaA: '/θriː/', esA: 'tres', b: 'tree', ipaB: '/triː/', esB: 'árbol' },
        { a: 'thank', ipaA: '/θæŋk/', esA: 'agradecer', b: 'tank', ipaB: '/tæŋk/', esB: 'tanque' }
      ],
      words: ['think','sink','three','tree','thank','thanks','anything','nothing','something','everything','both','month','mouth','with','birthday','healthy']
    },
    {
      id: 'th-voiced',
      title: '/ð/ interdental sonora (TH)  vs  /d/',
      phonemeA: '/ð/',
      phonemeB: '/d/',
      trap_es: 'En palabras frecuentes ("the", "this", "they", "than"), la TH vibra en la garganta — no es una /d/ golpeada.',
      mouthA: {
        label: 'Lengua entre dientes · CON vibración',
        voiced: true,
        tongue: 'M 112,162 Q 145,172 185,180 Q 210,195 220,225 Z',
        velum: 'M 200,120 Q 215,125 220,135',
        cue_es: 'Misma postura de /θ/ (lengua entre dientes), pero enciende la voz: siente la vibración al tocar tu cuello.'
      },
      mouthB: {
        label: 'Golpe alveolar /d/',
        voiced: true,
        tongue: 'M 128,142 Q 155,170 185,182 Q 210,195 220,225 Z',
        velum: 'M 200,120 Q 215,125 220,135',
        cue_es: 'La punta golpea detrás de los dientes (sonido /d/ de "day" o "dare").'
      },
      pairs: [
        { a: 'they', ipaA: '/ðeɪ/', esA: 'ellos', b: 'day', ipaB: '/deɪ/', esB: 'día' },
        { a: 'there', ipaA: '/ðer/', esA: 'allí', b: 'dare', ipaB: '/der/', esB: 'atreverse' }
      ],
      words: ['the','this','that','these','those','they','them','their','there','then','than','other','another','mother','father','brother','weather','together']
    },
    {
      id: 'v-vs-b',
      title: '/v/ labiodental  vs  /b/ bilabial',
      phonemeA: '/v/',
      phonemeB: '/b/',
      trap_es: 'En español B y V suenan igual. En inglés /v/ exige morder suavemente el labio inferior y dejar pasar aire vibrante.',
      mouthA: {
        label: 'Dientes superiores sobre labio inferior',
        voiced: true,
        tongue: 'M 125,210 Q 155,185 185,185 Q 210,195 220,225 Z',
        velum: 'M 200,120 Q 215,125 220,135',
        cue_es: 'Apoya los dientes de arriba sobre el labio de abajo y vibra: "vvvv-ery".'
      },
      mouthB: {
        label: 'Ambos labios cerrados',
        voiced: true,
        tongue: 'M 125,210 Q 155,185 185,185 Q 210,195 220,225 Z',
        velum: 'M 200,120 Q 215,125 220,135',
        cue_es: 'Junta ambos labios y suelta de golpe ("berry", "best").'
      },
      pairs: [
        { a: 'very', ipaA: '/ˈveri/', esA: 'muy', b: 'berry', ipaB: '/ˈberi/', esB: 'baya' },
        { a: 'vest', ipaA: '/vest/', esA: 'chaleco', b: 'best', ipaB: '/best/', esB: 'mejor' },
        { a: 'vine', ipaA: '/vaɪn/', esA: 'vid', b: 'fine', ipaB: '/faɪn/', esB: 'bien' }
      ],
      words: ['very','berry','vest','best','vine','never','ever','every','have','arrived','arrive','travel','visit','give','five','love','voice','movie','river','drive','over']
    },
    {
      id: 'h-aspirated',
      title: '/h/ aspirada suave  vs  H muda',
      phonemeA: '/h/',
      phonemeB: '∅',
      trap_es: 'La H en inglés casi nunca es muda (excepto "hour/honest"), pero tampoco es la J fuerte española: es un suspiro suave.',
      mouthA: {
        label: 'Soplo suave desde la garganta',
        voiced: false,
        tongue: 'M 125,212 Q 155,185 185,188 Q 210,198 220,225 Z',
        velum: 'M 200,120 Q 215,125 220,135',
        cue_es: 'Exhala aire suave como al empañar un espejo antes de la vocal ("hhh-ello").'
      },
      mouthB: {
        label: 'Inicio directo en vocal',
        voiced: true,
        tongue: 'M 125,212 Q 155,185 185,188 Q 210,198 220,225 Z',
        velum: 'M 200,120 Q 215,125 220,135',
        cue_es: 'Sin soplo inicial se vuelve otra palabra ("hat" -> "at", "heat" -> "eat").'
      },
      pairs: [
        { a: 'hat', ipaA: '/hæt/', esA: 'sombrero', b: 'at', ipaB: '/æt/', esB: 'en' },
        { a: 'heat', ipaA: '/hiːt/', esA: 'calor', b: 'eat', ipaB: '/iːt/', esB: 'comer' },
        { a: 'heart', ipaA: '/hɑːrt/', esA: 'corazón', b: 'art', ipaB: '/ɑːrt/', esB: 'arte' }
      ],
      words: ['hat','at','heat','eat','heart','art','hello','hostel','here','hardly','heard','house','home','happy','help','has','had','how','he','her','his','hungry','hotel','holiday']
    },
    {
      id: 'ae-vs-ah',
      title: '/æ/ abierta frontal  vs  /ʌ/ central breve',
      phonemeA: '/æ/',
      phonemeB: '/ʌ/',
      trap_es: 'El español tiene una sola "a". En inglés "cat" (/æ/, boca bien abierta) y "cut" (/ʌ/, corta y relajada) son dos palabras distintas.',
      mouthA: {
        label: 'Mandíbula baja · sonrisa amplia',
        voiced: true,
        tongue: 'M 125,218 Q 145,195 178,195 Q 208,200 220,225 Z',
        velum: 'M 200,120 Q 215,125 220,135',
        cue_es: 'Baja la mandíbula y estira los labios: suena entre "a" y "e" abierta ("cat", "France").'
      },
      mouthB: {
        label: 'Boca neutra · golpe corto',
        voiced: true,
        tongue: 'M 125,212 Q 155,185 185,182 Q 210,195 220,225 Z',
        velum: 'M 200,120 Q 215,125 220,135',
        cue_es: 'Vocal central, corta y relajada ("cut", "won", "under", "such").'
      },
      pairs: [
        { a: 'cat', ipaA: '/kæt/', esA: 'gato', b: 'cut', ipaB: '/kʌt/', esB: 'cortar' },
        { a: 'bat', ipaA: '/bæt/', esA: 'murciélago', b: 'but', ipaB: '/bʌt/', esB: 'pero' },
        { a: 'bad', ipaA: '/bæd/', esA: 'malo', b: 'bed', ipaB: '/bed/', esB: 'cama' }
      ],
      words: ['cat','cut','bat','but','bad','bed','france','canada','spanish','italian','understand','under','such','won','what','country','much','money','just','study','lunch','sunny','actually']
    },
    {
      id: 'sh-vs-ch',
      title: '/ʃ/ continua suave (SH)  vs  /tʃ/ explosiva (CH)',
      phonemeA: '/ʃ/',
      phonemeB: '/tʃ/',
      trap_es: 'Muchos hispanohablantes dicen "cheap" cuando quieren decir "sheep", o "watch" en vez de "wash".',
      mouthA: {
        label: 'Aire continuo suave (shhh)',
        voiced: false,
        tongue: 'M 132,154 Q 158,150 185,172 Q 210,192 220,225 Z',
        velum: 'M 200,120 Q 215,125 220,135',
        cue_es: 'Redondea un poco los labios y deja fluir aire continuo sin golpe inicial (como pedir silencio).'
      },
      mouthB: {
        label: 'Bloqueo + explosión (ch)',
        voiced: false,
        tongue: 'M 126,142 Q 155,152 185,175 Q 210,192 220,225 Z',
        velum: 'M 200,120 Q 215,125 220,135',
        cue_es: 'Bloquea primero con la lengua arriba y suelta de golpe ("chair", "watch", "change").'
      },
      pairs: [
        { a: 'share', ipaA: '/ʃer/', esA: 'compartir', b: 'chair', ipaB: '/tʃer/', esB: 'silla' },
        { a: 'wash', ipaA: '/wɑːʃ/', esA: 'lavar', b: 'watch', ipaB: '/wɑːtʃ/', esB: 'mirar / reloj' },
        { a: 'cash', ipaA: '/kæʃ/', esA: 'efectivo', b: 'catch', ipaB: '/kætʃ/', esB: 'atrapar' }
      ],
      words: ['share','chair','wash','watch','cash','catch','she','should','spanish','british','speech','change','french','china','chinese','shop','shoes','shower','finish','beach','teacher','lunch']
    },
    {
      id: 'ou-vs-aw',
      title: '/oʊ/ diptongo redondeado  vs  /ɔː/ vocal abierta',
      phonemeA: '/oʊ/',
      phonemeB: '/ɔː/',
      trap_es: 'En "boat", "no" o "know", la O inglesa se desliza hacia una "u" suave al final (/oʊ/) — no es una "o" plana.',
      mouthA: {
        label: 'Desliza de O -> U cerrando labios',
        voiced: true,
        tongue: 'M 125,215 Q 155,185 190,160 Q 212,175 220,225 Z',
        velum: 'M 200,120 Q 215,125 220,135',
        cue_es: 'Empieza en "o" y cierra gradualmente los labios hacia "u" al final ("bo-ut", "no-u").'
      },
      mouthB: {
        label: 'Mandíbula abierta · sin deslizar',
        voiced: true,
        tongue: 'M 125,218 Q 160,195 195,182 Q 215,192 220,225 Z',
        velum: 'M 200,120 Q 215,125 220,135',
        cue_es: 'Abre más la mandíbula y mantén la vocal estable ("bought", "caught", "audience").'
      },
      pairs: [
        { a: 'boat', ipaA: '/boʊt/', esA: 'barco', b: 'bought', ipaB: '/bɔːt/', esB: 'compró' },
        { a: 'coat', ipaA: '/koʊt/', esA: 'abrigo', b: 'caught', ipaB: '/kɔːt/', esB: 'atrapó' },
        { a: 'note', ipaA: '/noʊt/', esA: 'nota', b: 'not', ipaB: '/nɑːt/', esB: 'no' }
      ],
      words: ['boat','bought','coat','caught','note','not','own','no','know','only','tomorrow','moment','before','audience','australia','australian','because','mexico','hello','phone','home','go','cold','open']
    },
    {
      id: 'dge-vs-y',
      title: '/dʒ/ vibrante (J / soft G)  vs  /j/ suave (Y)',
      phonemeA: '/dʒ/',
      phonemeB: '/j/',
      trap_es: 'La J en "Japan" o "job" y la G en "Germany" NUNCA suenan como la J fuerte española: vibran como una "y" con golpe inicial.',
      mouthA: {
        label: 'Bloqueo + vibración /dʒ/',
        voiced: true,
        tongue: 'M 126,142 Q 155,152 185,175 Q 210,192 220,225 Z',
        velum: 'M 200,120 Q 215,125 220,135',
        cue_es: 'Toca el paladar con la lengua, suelta con vibración sonora (como "ch" pero vibrando la garganta).'
      },
      mouthB: {
        label: 'Deslizamiento suave /j/',
        voiced: true,
        tongue: 'M 125,205 Q 145,152 175,146 Q 202,165 220,225 Z',
        velum: 'M 200,120 Q 215,125 220,135',
        cue_es: 'Sin bloqueo ni golpe: la lengua se acerca y desliza suavemente ("yet", "you", "yes").'
      },
      pairs: [
        { a: 'jet', ipaA: '/dʒet/', esA: 'avión jet', b: 'yet', ipaB: '/jet/', esB: 'todavía' },
        { a: 'joke', ipaA: '/dʒoʊk/', esA: 'chiste', b: 'yolk', ipaB: '/joʊk/', esB: 'yema' }
      ],
      words: ['jet','yet','joke','yolk','japan','japanese','germany','german','argentina','argentinian','exchange','just','job','join','jacket','enjoy','journey','july','june','general','college','language']
    },
    {
      id: 's-cluster',
      title: 'S líquida inicial (/s/ + consonante sin "e")',
      phonemeA: '/s/+C',
      phonemeB: 'e+/s/',
      trap_es: 'Error #1 del hispanohablante: añadir una "e" fantasma ("e-Spain", "e-student", "e-stay"). Alarga la S sola antes de la consonante.',
      mouthA: {
        label: 'Siseo directo: sss-tay',
        voiced: false,
        tongue: 'M 126,155 Q 150,168 185,180 Q 210,195 220,225 Z',
        velum: 'M 200,120 Q 215,125 220,135',
        cue_es: 'Empieza silbando una "sss" pura sin activar la voz todavía, y cae directo en la consonante: "sss-pain".'
      },
      mouthB: {
        label: 'Evitar vocal fantasma',
        voiced: true,
        tongue: 'M 125,205 Q 150,175 180,175 Q 208,190 220,225 Z',
        velum: 'M 200,120 Q 215,125 220,135',
        cue_es: 'Si enciendes la garganta antes de la S aparece la "e" intrusa ("e-state"). Mantén el inicio mudo.'
      },
      pairs: [
        { a: 'stay', ipaA: '/steɪ/', esA: 'quedarse', b: 'state', ipaB: '/steɪt/', esB: 'estado' },
        { a: 'speak', ipaA: '/spiːk/', esA: 'hablar', b: 'study', ipaB: '/ˈstʌdi/', esB: 'estudiar' }
      ],
      words: ['stay','state','states','spain','spanish','student','studio','speech','scarcely','school','speak','study','start','stop','story','sport','special','street','strong','small','smart','smile']
    },
    {
      id: 'er-rhotic',
      title: '/ɜːr/ vocal central con R  vs  /ɔː/ abierta',
      phonemeA: '/ɜːr/',
      phonemeB: '/ɔː/',
      trap_es: 'En "work", "first", "heard" o "world", las letras i/e/o/u suenan TODAS igual: una vocal central /ɜːr/ con la lengua enrollada hacia atrás.',
      mouthA: {
        label: 'Lengua central recogida · sin tocar paladar',
        voiced: true,
        tongue: 'M 135,205 Q 160,165 185,168 Q 210,185 220,225 Z',
        velum: 'M 200,120 Q 215,125 220,135',
        cue_es: 'Recoge suavemente la punta de la lengua hacia atrás sin tocar nada arriba y redondea apenas los labios.'
      },
      mouthB: {
        label: 'Vocal abierta sin R ("walk")',
        voiced: true,
        tongue: 'M 125,218 Q 160,195 195,182 Q 215,192 220,225 Z',
        velum: 'M 200,120 Q 215,125 220,135',
        cue_es: 'Lengua baja y relajada ("walk", "board", "ward") — no confundas "work" con "walk".'
      },
      pairs: [
        { a: 'work', ipaA: '/wɜːrk/', esA: 'trabajar', b: 'walk', ipaB: '/wɔːk/', esB: 'caminar' },
        { a: 'word', ipaA: '/wɜːrd/', esA: 'palabra', b: 'ward', ipaB: '/wɔːrd/', esB: 'pabellón' },
        { a: 'bird', ipaA: '/bɜːrd/', esA: 'pájaro', b: 'board', ipaB: '/bɔːrd/', esB: 'tablero' }
      ],
      words: ['work','walk','word','ward','bird','board','first','heard','world','girl','learn','early','turn','nurse','circumstances','person','perfect','journey','university','birthday']
    }
  ];

  function findMinimalPairForWord(rawWord) {
    var w = String(rawWord || '').toLowerCase().replace(/^'+|'+$/g, '').trim();
    if (!w) return MINIMAL_PAIRS_DB[0];

    // 1. Direct lookup in word lists
    for (var i = 0; i < MINIMAL_PAIRS_DB.length; i++) {
      if (MINIMAL_PAIRS_DB[i].words.indexOf(w) !== -1) return MINIMAL_PAIRS_DB[i];
    }

    // 2. Pattern fallback for any English word across A1-C1
    if (/^(st|sp|sc|sk|sm|sn|sl|sw)/.test(w)) return findById('s-cluster');
    if (/^(the|this|that|they|them|their|there|then|than)/.test(w)) return findById('th-voiced');
    if (w.indexOf('th') !== -1) return findById('th-voiceless');
    if (w.indexOf('v') !== -1) return findById('v-vs-b');
    if (w.indexOf('sh') !== -1 || w.indexOf('ch') !== -1) return findById('sh-vs-ch');
    if (/^(j|ge|gi)/.test(w)) return findById('dge-vs-y');
    if (w[0] === 'h' && w !== 'hour' && w !== 'honest') return findById('h-aspirated');
    if (/(ir|ur|ear|wor)/.test(w)) return findById('er-rhotic');
    if (/(ee|ea)/.test(w)) return findById('i-tense-lax');
    if (/(oo|ould)/.test(w)) return findById('u-tense-lax');
    if (/(oa|ow)/.test(w)) return findById('ou-vs-aw');
    return findById('i-tense-lax');
  }

  function findById(id) {
    for (var i = 0; i < MINIMAL_PAIRS_DB.length; i++) {
      if (MINIMAL_PAIRS_DB[i].id === id) return MINIMAL_PAIRS_DB[i];
    }
    return MINIMAL_PAIRS_DB[0];
  }

  var api = {
    MINIMAL_PAIRS_DB: MINIMAL_PAIRS_DB,
    findMinimalPairForWord: findMinimalPairForWord,
    findById: findById
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.EAParesMinimos = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
