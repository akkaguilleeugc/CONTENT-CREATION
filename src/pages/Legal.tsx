/* Privacy Policy, Terms of Use, Cookies & storage, and Support — in English, Español and Português (Brasil).
   Public routes (no account needed): /privacy, /terms, /cookies, /support. */
import { ArrowLeft } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { LANG, type Lang } from '@/lib/i18n';
import { LEGAL } from '@/lib/legal';

type Doc = { title: string; intro: string; sections: [string, string[]][] };
type Docs = Record<'privacy' | 'terms' | 'cookies' | 'support', Doc>;

const C = LEGAL.country;
const mail = LEGAL.email;

const EN: Docs = {
  privacy: {
    title: "Privacy Policy",
    intro: `${LEGAL.app} is a private workspace for content creators. This policy explains what we store, why, where, and the control you have over it. In short: your content is yours, we don't sell it, we don't track you, and you can export or delete everything at any time.`,
    sections: [
      ['Who is responsible', [`${LEGAL.owner} publishes ${LEGAL.app} and is the data controller. Contact: ${mail}.`]],
      ['What we store', [
        'Content you create: ideas, videos and their scripts, shots and checklists, tasks, events, habits, goals, time logs, statistics you enter, Brand Kit items and the files you upload.',
        'Preferences: profile name and handle, language, theme, categories, platforms and similar settings.',
        `If you create an account: your email address, your password and recovery key stored only as secure hashes (never in readable form), plus a random device identifier used to sync your devices.`,
        'If you turn on push notifications on a device: the push address your browser or phone gives us for it, and the titles and times of your upcoming reminders, so they can be delivered.',
        'Connected accounts (optional): if you connect Instagram, YouTube or TikTok, the access that network gives KROOPY (stored encrypted), your public profile (name, handle, photo), your follower count per day and the statistics of your recent posts, which are added to your Analytics. Access is read-only: KROOPY cannot post, comment or read your messages.',
        'Voice ideas: if you are signed in, the recording is sent to OpenAI to turn it into text and is not kept by KROOPY; if you are not, your browser’s own dictation is used.',
        'Plans and invites: your plan (Free or Pro), until when Pro lasts, your invite code and how many people joined with it.',
        'Feedback you choose to send: your message and rating, without your email or account attached.',
        'Anonymous usage statistics, only if you turn them on (Settings → Privacy & legal): once a day, that the app was used, the week you started using it and how many times a few actions happened (for example “ideas created: 3”). No account, device identifier or IP address is attached, so nobody can be identified.',
        'We do not collect contacts, location or advertising identifiers, and we do not use tracking pixels or third-party trackers.',
      ]],
      ['Where it is stored', [
        `Without an account, everything stays on your device (browser storage). It never leaves it.`,
        'With an account, a copy is stored in our cloud storage, run on our hosting provider Netlify (our processor), so your devices can sync. Your data is kept separately for your account and is only released to your signed-in devices.',
        'Push notifications travel through the push service of your browser or phone (for example Apple, Google, Mozilla or Microsoft), encrypted so that the service can’t read them.',
        'If you use KROOPY AI: your messages and a short summary of your KROOPY data (ideas, calendar, tasks, goals, statistics you entered) are sent to OpenAI (our processor) to write the answer. OpenAI does not use them to train its models and keeps them for up to 30 days only to prevent abuse. Your conversations are saved in your account, and you can delete them at any time.',
        'Connected accounts: the statistics come from the official APIs of Meta (Instagram), Google (YouTube) and TikTok, under their terms; you can also review or remove KROOPY’s access from your account settings on each network.',
        'The app itself is served by our hosting provider, which may keep short-lived technical logs (such as IP addresses) for security.',
      ]],
      ['Why (legal basis)', [
        'To provide the service you asked for — your workspace and, if you sign in, syncing it between your devices (performance of a contract).',
        'To keep the service secure and prevent abuse (legitimate interest).',
        'Notifications, connected accounts and anonymous usage statistics only after you turn them on (consent, which you can withdraw at any time).',
      ]],
      ['How long', [
        'Your data is kept while you use the app. Deleting a record removes it from all your synced devices. Deleting your account (Account & sync → Delete account) permanently deletes your account, synced records and uploaded files from the cloud.',
        'Disconnecting an account (Settings → Connected accounts) deletes KROOPY’s access to it straight away; the numbers already imported stay in your Analytics until you delete them. Deleting your account also deletes every connection.',
        'Anonymous usage totals and feedback can’t be linked to you, so they are kept to improve KROOPY.',
        'Data stored only on a device stays there until you remove it (Settings → Data → Reset everything) or clear the browser data.',
      ]],
      ['Your rights', [
        'You can access, correct, export (Settings → Data → Export backup), restrict, object to processing of, and delete your data, and you can withdraw consent at any time.',
        `To exercise any right, write to ${mail}. If you think we handle your data unlawfully, you can complain to your data protection authority (in ${C.en}, the AEPD).`,
      ]],
      ['International transfers', ['Our providers may process data outside your country. When they do, they rely on appropriate safeguards such as the European Commission’s Standard Contractual Clauses.']],
      ['Security', ['Connections are encrypted (HTTPS/TLS), passwords and recovery keys are stored only as salted hashes (scrypt), sign-ins are protected against repeated guessing, and every request is checked against the account it belongs to.']],
      ['Children', ['KROOPY is not directed to children under 16, and we do not knowingly collect their data.']],
      ['Changes', ['If this policy changes in a meaningful way, we will tell you in the app before the change applies.']],
    ],
  },
  terms: {
    title: "Terms of Use",
    intro: `These terms govern your use of ${LEGAL.app}. By using the app you agree to them.`,
    sections: [
      ['The service', [`${LEGAL.app} helps you plan, produce and track content. It works on your device; with an account, it also syncs your data between your devices.`]],
      ['Your account', ['Keep your password safe and tell us if you suspect unauthorised use. You are responsible for activity under your account.']],
      ['Your content', ['Everything you create or upload remains yours. You give us only the permission needed to store, sync and display it to you. You must have the rights to the content you upload.']],
      ['Plans', ['KROOPY Free costs nothing. Pro currently can only be earned by inviting creators or be given by us, for the days shown in your account; when those days end you return to Free and keep all your content. If paid plans arrive, the price will be shown clearly before you pay.']],
      ['Connected accounts', ['When you connect Instagram, YouTube or TikTok you must be allowed to use that account, and you also follow that network’s terms. You can disconnect at any time.']],
      ['Acceptable use', ['Do not use KROOPY to break the law, infringe others’ rights, upload malware, or try to access other people’s data or disrupt the service.']],
      ['Availability', ['We work to keep KROOPY available and your data safe, but the service is provided “as is”. Keep backups of important work (Settings → Data → Export backup).']],
      ['Liability', ['To the extent permitted by law, we are not liable for indirect damages or loss of data. Nothing in these terms limits rights you have as a consumer.']],
      ['Ending', ['You can stop using KROOPY and delete your account at any time from Account & sync. We may suspend accounts that seriously breach these terms.']],
      ['Law', [`These terms are governed by the laws of ${C.en}. Questions: ${mail}.`]],
    ],
  },
  cookies: {
    title: "Cookies & storage",
    intro: `${LEGAL.app} uses no cookies and no advertising or third-party trackers. It uses the device storage it needs to work; anonymous usage statistics are only sent if you turn them on.`,
    sections: [
      ['What is stored on your device', [
        'IndexedDB: your workspace (records and uploaded files), so the app works offline.',
        'Local storage: preferences (language, theme, sidebar), the sync queue and, if you sign in, your session so you stay signed in; an invite code from a friend’s link (for 30 days); and, only if you allow usage statistics, today’s anonymous counters until they are sent.',
        'Service worker cache: the app’s own files, so it opens instantly and offline.',
      ]],
      ['Third parties', ['No third-party cookies are set. Fonts and icons are served from KROOPY itself.']],
      ['Control', ['You can delete all of it from Settings → Data → Reset everything, or by clearing this site’s data in your browser settings.']],
    ],
  },
  support: {
    title: "Support",
    intro: `Need help with ${LEGAL.app}? Write to ${mail} — we usually reply within two working days.`,
    sections: [
      ['Sync between laptop and phone', ['Sign in with the same account on both (Account & sync). Changes appear on the other device within seconds; offline changes sync when you reconnect.']],
      ['Install the app', ['iPhone: open the site in Safari → Share → Add to Home Screen. Android: menu → Install app. Computer: the install icon in the address bar.']],
      ['Export or delete your data', ['Export: Settings → Data → Export backup. Delete your account and cloud data: Account & sync → Delete account.']],
      ['Change the language', ['Settings → Language, or the language button in the sidebar.']],
    ],
  },
};

const ES: Docs = {
  privacy: {
    title: "Política de privacidad",
    intro: `${LEGAL.app} es un espacio de trabajo privado para creadores de contenido. Esta política explica qué guardamos, por qué, dónde y el control que tienes. En resumen: tu contenido es tuyo, no lo vendemos, no te rastreamos y puedes exportarlo o borrarlo todo cuando quieras.`,
    sections: [
      ['Responsable', [`${LEGAL.owner} publica ${LEGAL.app} y es el responsable del tratamiento. Contacto: ${mail}.`]],
      ['Qué guardamos', [
        'El contenido que creas: ideas, vídeos con sus guiones, planos y checklists, tareas, eventos, hábitos, objetivos, registros de tiempo, estadísticas que introduces, elementos del Brand Kit y los archivos que subes.',
        'Preferencias: nombre y usuario del perfil, idioma, tema, categorías, plataformas y ajustes similares.',
        'Si creas una cuenta: tu correo electrónico, tu contraseña y tu clave de recuperación guardadas solo como hash seguro (nunca en forma legible) y un identificador aleatorio de dispositivo para sincronizar tus dispositivos.',
        'Si activas las notificaciones push en un dispositivo: la dirección push que tu navegador o móvil nos da para él y los títulos y horas de tus próximos recordatorios, para poder entregarlos.',
        'Cuentas conectadas (opcional): si conectas Instagram, YouTube o TikTok, el acceso que esa red da a KROOPY (guardado cifrado), tu perfil público (nombre, usuario, foto), tus seguidores por día y las estadísticas de tus publicaciones recientes, que se añaden a tus Estadísticas. El acceso es de solo lectura: KROOPY no puede publicar, comentar ni leer tus mensajes.',
        'Ideas por voz: si has iniciado sesión, la grabación se envía a OpenAI para pasarla a texto y KROOPY no la guarda; si no, se usa el dictado de tu propio navegador.',
        'Planes e invitaciones: tu plan (Free o Pro), hasta cuándo dura Pro, tu código de invitación y cuántas personas se unieron con él.',
        'Opiniones que decidas enviar: tu mensaje y valoración, sin tu correo ni tu cuenta.',
        'Estadísticas de uso anónimas, solo si las activas (Ajustes → Privacidad y legal): una vez al día, que se usó la app, la semana en que empezaste a usarla y cuántas veces ocurrieron algunas acciones (por ejemplo «ideas creadas: 3»). No se adjunta ninguna cuenta, identificador de dispositivo ni dirección IP, así que nadie puede ser identificado.',
        'No recopilamos contactos, ubicación ni identificadores publicitarios, y no usamos píxeles de seguimiento ni rastreadores de terceros.',
      ]],
      ['Dónde se guarda', [
        'Sin cuenta, todo se queda en tu dispositivo (almacenamiento del navegador). Nunca sale de él.',
        'Con cuenta, se guarda una copia en nuestro almacenamiento en la nube, alojado en nuestro proveedor Netlify (encargado del tratamiento), para que tus dispositivos se sincronicen. Tus datos se guardan separados por cuenta y solo se entregan a tus dispositivos con la sesión iniciada.',
        'Las notificaciones push viajan por el servicio push de tu navegador o móvil (por ejemplo Apple, Google, Mozilla o Microsoft), cifradas para que ese servicio no pueda leerlas.',
        'Si usas KROOPY AI: tus mensajes y un breve resumen de tus datos de KROOPY (ideas, calendario, tareas, objetivos, estadísticas que introduces) se envían a OpenAI (encargado del tratamiento) para redactar la respuesta. OpenAI no los usa para entrenar sus modelos y los conserva un máximo de 30 días solo para prevenir abusos. Tus conversaciones se guardan en tu cuenta y puedes borrarlas cuando quieras.',
        'Cuentas conectadas: las estadísticas vienen de las API oficiales de Meta (Instagram), Google (YouTube) y TikTok, según sus condiciones; también puedes revisar o quitar el acceso de KROOPY desde los ajustes de tu cuenta en cada red.',
        'La aplicación la sirve nuestro proveedor de alojamiento, que puede conservar registros técnicos breves (como direcciones IP) por seguridad.',
      ]],
      ['Para qué (base legal)', [
        'Para prestarte el servicio que pides: tu espacio de trabajo y, si inicias sesión, su sincronización entre dispositivos (ejecución de un contrato).',
        'Para mantener el servicio seguro y evitar abusos (interés legítimo).',
        'Notificaciones, cuentas conectadas y estadísticas de uso anónimas solo después de que las actives (consentimiento, que puedes retirar cuando quieras).',
      ]],
      ['Cuánto tiempo', [
        'Tus datos se conservan mientras uses la app. Borrar un registro lo elimina de todos tus dispositivos sincronizados. Borrar tu cuenta (Cuenta y sincronización → Eliminar cuenta) elimina de forma permanente tu cuenta, los registros sincronizados y los archivos subidos de la nube.',
        'Desconectar una cuenta (Ajustes → Cuentas conectadas) borra al momento el acceso de KROOPY; los números ya importados siguen en tus Estadísticas hasta que los borres. Eliminar tu cuenta también elimina todas las conexiones.',
        'Los totales de uso anónimos y las opiniones no se pueden relacionar contigo, por eso se conservan para mejorar KROOPY.',
        'Los datos guardados solo en un dispositivo permanecen allí hasta que los borres (Ajustes → Datos → Restablecer todo) o borres los datos del navegador.',
      ]],
      ['Tus derechos', [
        'Puedes acceder, rectificar, exportar (Ajustes → Datos → Exportar copia), limitar, oponerte al tratamiento y suprimir tus datos, y retirar tu consentimiento en cualquier momento.',
        `Para ejercer cualquier derecho, escribe a ${mail}. Si crees que tratamos tus datos de forma ilícita, puedes reclamar ante la autoridad de protección de datos (en ${C.es}, la AEPD).`,
      ]],
      ['Transferencias internacionales', ['Nuestros proveedores pueden tratar datos fuera de tu país. Cuando lo hacen, se basan en garantías adecuadas como las Cláusulas Contractuales Tipo de la Comisión Europea.']],
      ['Seguridad', ['Las conexiones están cifradas (HTTPS/TLS), las contraseñas y claves de recuperación se guardan solo como hash con sal (scrypt), el inicio de sesión está protegido contra intentos repetidos y cada petición se comprueba contra la cuenta a la que pertenece.']],
      ['Menores', ['KROOPY no está dirigido a menores de 16 años y no recopilamos sus datos de forma consciente.']],
      ['Cambios', ['Si esta política cambia de forma relevante, te lo diremos en la app antes de que se aplique.']],
    ],
  },
  terms: {
    title: "Términos de uso",
    intro: `Estos términos regulan el uso de ${LEGAL.app}. Al usar la app, los aceptas.`,
    sections: [
      ['El servicio', [`${LEGAL.app} te ayuda a planificar, producir y medir tu contenido. Funciona en tu dispositivo; con una cuenta, además sincroniza tus datos entre tus dispositivos.`]],
      ['Tu cuenta', ['Mantén tu contraseña a salvo y avísanos si sospechas un uso no autorizado. Eres responsable de la actividad de tu cuenta.']],
      ['Tu contenido', ['Todo lo que creas o subes sigue siendo tuyo. Solo nos das el permiso necesario para guardarlo, sincronizarlo y mostrártelo. Debes tener los derechos del contenido que subes.']],
      ['Planes', ['KROOPY Free es gratis. Por ahora, Pro solo se consigue invitando a creadores o porque te lo regalemos, durante los días que ves en tu cuenta; cuando terminan vuelves a Free y conservas todo tu contenido. Si llegan planes de pago, verás el precio claramente antes de pagar.']],
      ['Cuentas conectadas', ['Al conectar Instagram, YouTube o TikTok debes tener permiso para usar esa cuenta y aceptas también las condiciones de esa red. Puedes desconectarla cuando quieras.']],
      ['Uso aceptable', ['No uses KROOPY para infringir la ley o derechos de terceros, subir malware, intentar acceder a datos de otras personas o interrumpir el servicio.']],
      ['Disponibilidad', ['Trabajamos para que KROOPY esté disponible y tus datos seguros, pero el servicio se ofrece “tal cual”. Guarda copias de tu trabajo importante (Ajustes → Datos → Exportar copia).']],
      ['Responsabilidad', ['En la medida que permita la ley, no respondemos de daños indirectos ni de pérdida de datos. Nada en estos términos limita tus derechos como consumidor.']],
      ['Baja', ['Puedes dejar de usar KROOPY y eliminar tu cuenta cuando quieras desde Cuenta y sincronización. Podemos suspender cuentas que incumplan gravemente estos términos.']],
      ['Ley aplicable', [`Estos términos se rigen por las leyes de ${C.es}. Dudas: ${mail}.`]],
    ],
  },
  cookies: {
    title: "Cookies y almacenamiento",
    intro: `${LEGAL.app} no usa cookies ni rastreadores publicitarios o de terceros. Usa el almacenamiento del dispositivo que necesita para funcionar; las estadísticas de uso anónimas solo se envían si las activas.`,
    sections: [
      ['Qué se guarda en tu dispositivo', [
        'IndexedDB: tu espacio de trabajo (registros y archivos subidos), para que la app funcione sin conexión.',
        'Almacenamiento local: preferencias (idioma, tema, barra lateral), la cola de sincronización y, si inicias sesión, tu sesión para que sigas conectado; un código de invitación del enlace de un amigo (30 días); y, solo si permites las estadísticas de uso, los contadores anónimos del día hasta que se envían.',
        'Caché del service worker: los archivos de la propia app, para que se abra al instante y sin conexión.',
      ]],
      ['Terceros', ['No se instalan cookies de terceros. Las fuentes y los iconos se sirven desde el propio KROOPY.']],
      ['Control', ['Puedes borrarlo todo desde Ajustes → Datos → Restablecer todo, o borrando los datos de este sitio en los ajustes de tu navegador.']],
    ],
  },
  support: {
    title: "Soporte",
    intro: `¿Necesitas ayuda con ${LEGAL.app}? Escribe a ${mail}; solemos responder en dos días laborables.`,
    sections: [
      ['Sincronizar portátil y móvil', ['Inicia sesión con la misma cuenta en ambos (Cuenta y sincronización). Los cambios aparecen en el otro dispositivo en segundos; los cambios sin conexión se sincronizan al volver a conectarte.']],
      ['Instalar la app', ['iPhone: abre la web en Safari → Compartir → Añadir a pantalla de inicio. Android: menú → Instalar app. Ordenador: el icono de instalar en la barra de direcciones.']],
      ['Exportar o borrar tus datos', ['Exportar: Ajustes → Datos → Exportar copia. Eliminar tu cuenta y los datos en la nube: Cuenta y sincronización → Eliminar cuenta.']],
      ['Cambiar el idioma', ['Ajustes → Idioma, o el botón de idioma de la barra lateral.']],
    ],
  },
};

const PT: Docs = {
  privacy: {
    title: "Política de privacidade",
    intro: `${LEGAL.app} é um espaço de trabalho privado para criadores de conteúdo. Esta política explica o que guardamos, por quê, onde e o controle que você tem. Resumindo: seu conteúdo é seu, não o vendemos, não rastreamos você e você pode exportar ou excluir tudo quando quiser.`,
    sections: [
      ['Responsável', [`${LEGAL.owner} publica o ${LEGAL.app} e é o controlador dos dados. Contato: ${mail}.`]],
      ['O que guardamos', [
        'O conteúdo que você cria: ideias, vídeos com roteiros, planos e checklists, tarefas, eventos, hábitos, metas, registros de tempo, estatísticas que você informa, itens do Brand Kit e os arquivos que você envia.',
        'Preferências: nome e usuário do perfil, idioma, tema, categorias, plataformas e ajustes semelhantes.',
        'Se você criar uma conta: seu e-mail, sua senha e sua chave de recuperação guardadas só como hash seguro (nunca de forma legível), além de um identificador aleatório de dispositivo usado para sincronizar seus aparelhos.',
        'Se você ativar as notificações push em um dispositivo: o endereço push que o navegador ou celular nos fornece para ele e os títulos e horários dos seus próximos lembretes, para que possam ser entregues.',
        'Contas conectadas (opcional): se você conectar Instagram, YouTube ou TikTok, o acesso que essa rede dá ao KROOPY (guardado criptografado), seu perfil público (nome, usuário, foto), seus seguidores por dia e as estatísticas dos seus posts recentes, que são adicionadas às suas Estatísticas. O acesso é só de leitura: o KROOPY não pode publicar, comentar nem ler suas mensagens.',
        'Ideias por voz: se você estiver conectado, a gravação é enviada à OpenAI para virar texto e o KROOPY não a guarda; se não, é usado o ditado do próprio navegador.',
        'Planos e convites: seu plano (Free ou Pro), até quando o Pro vale, seu código de convite e quantas pessoas entraram com ele.',
        'Opiniões que você decidir enviar: sua mensagem e avaliação, sem seu e-mail nem sua conta.',
        'Estatísticas de uso anônimas, só se você ativá-las (Configurações → Privacidade e legal): uma vez por dia, que o app foi usado, a semana em que você começou a usá-lo e quantas vezes algumas ações aconteceram (por exemplo «ideias criadas: 3»). Nenhuma conta, identificador de dispositivo ou endereço IP é anexado, então ninguém pode ser identificado.',
        'Não coletamos contatos, localização nem identificadores de publicidade, e não usamos pixels de rastreamento nem rastreadores de terceiros.',
      ]],
      ['Onde fica armazenado', [
        'Sem conta, tudo fica no seu dispositivo (armazenamento do navegador). Nunca sai dele.',
        'Com conta, uma cópia fica no nosso armazenamento na nuvem, hospedado no nosso provedor Netlify (operador), para que seus dispositivos sincronizem. Seus dados ficam separados por conta e só são entregues aos seus dispositivos conectados.',
        'As notificações push passam pelo serviço push do seu navegador ou celular (por exemplo Apple, Google, Mozilla ou Microsoft), criptografadas para que esse serviço não possa lê-las.',
        'Se você usar o KROOPY AI: suas mensagens e um breve resumo dos seus dados no KROOPY (ideias, calendário, tarefas, metas, estatísticas que você informa) são enviados à OpenAI (operador) para escrever a resposta. A OpenAI não os usa para treinar seus modelos e os guarda por no máximo 30 dias apenas para prevenir abusos. Suas conversas ficam salvas na sua conta e você pode excluí-las quando quiser.',
        'Contas conectadas: as estatísticas vêm das APIs oficiais da Meta (Instagram), do Google (YouTube) e do TikTok, conforme os termos deles; você também pode revisar ou remover o acesso do KROOPY nas configurações da sua conta em cada rede.',
        'O app é servido pelo nosso provedor de hospedagem, que pode manter registros técnicos breves (como endereços IP) por segurança.',
      ]],
      ['Para quê (base legal)', [
        'Para prestar o serviço que você pediu: seu espaço de trabalho e, se você entrar na conta, a sincronização entre dispositivos (execução de contrato).',
        'Para manter o serviço seguro e evitar abusos (legítimo interesse).',
        'Notificações, contas conectadas e estatísticas de uso anônimas só depois que você as ativar (consentimento, que pode ser revogado a qualquer momento).',
      ]],
      ['Por quanto tempo', [
        'Seus dados ficam guardados enquanto você usar o app. Excluir um registro o remove de todos os seus dispositivos sincronizados. Excluir sua conta (Conta e sincronização → Excluir conta) apaga permanentemente sua conta, os registros sincronizados e os arquivos enviados da nuvem.',
        'Desconectar uma conta (Configurações → Contas conectadas) apaga na hora o acesso do KROOPY; os números já importados ficam nas suas Estatísticas até você apagá-los. Excluir sua conta também apaga todas as conexões.',
        'Os totais de uso anônimos e as opiniões não podem ser ligados a você, por isso são mantidos para melhorar o KROOPY.',
        'Dados guardados só em um dispositivo ficam lá até você removê-los (Configurações → Dados → Redefinir tudo) ou limpar os dados do navegador.',
      ]],
      ['Seus direitos', [
        'Você pode acessar, corrigir, exportar (Configurações → Dados → Exportar backup), restringir, se opor ao tratamento e excluir seus dados, e revogar o consentimento a qualquer momento (LGPD e RGPD).',
        `Para exercer qualquer direito, escreva para ${mail}. Se achar que tratamos seus dados de forma ilegal, você pode reclamar à autoridade de proteção de dados (no Brasil, a ANPD).`,
      ]],
      ['Transferências internacionais', ['Nossos provedores podem tratar dados fora do seu país. Quando isso acontece, eles se baseiam em garantias adequadas, como as Cláusulas Contratuais Padrão.']],
      ['Segurança', ['As conexões são criptografadas (HTTPS/TLS), senhas e chaves de recuperação são guardadas só como hash com salt (scrypt), o login é protegido contra tentativas repetidas e cada requisição é verificada contra a conta a que pertence.']],
      ['Crianças', ['O KROOPY não é direcionado a menores de 16 anos, e não coletamos dados deles conscientemente.']],
      ['Alterações', ['Se esta política mudar de forma relevante, avisaremos no app antes que a mudança se aplique.']],
    ],
  },
  terms: {
    title: "Termos de uso",
    intro: `Estes termos regem o uso do ${LEGAL.app}. Ao usar o app, você concorda com eles.`,
    sections: [
      ['O serviço', [`O ${LEGAL.app} ajuda você a planejar, produzir e acompanhar seu conteúdo. Funciona no seu dispositivo; com uma conta, também sincroniza seus dados entre seus aparelhos.`]],
      ['Sua conta', ['Mantenha sua senha segura e nos avise se suspeitar de uso não autorizado. Você é responsável pela atividade na sua conta.']],
      ['Seu conteúdo', ['Tudo o que você cria ou envia continua sendo seu. Você nos dá apenas a permissão necessária para guardar, sincronizar e mostrar esse conteúdo a você. Você precisa ter os direitos sobre o que envia.']],
      ['Planos', ['O KROOPY Free é gratuito. Por enquanto, o Pro só pode ser conquistado convidando criadores ou presenteado por nós, pelos dias mostrados na sua conta; quando acabam, você volta ao Free e mantém todo o seu conteúdo. Se chegarem planos pagos, o preço será mostrado com clareza antes do pagamento.']],
      ['Contas conectadas', ['Ao conectar Instagram, YouTube ou TikTok, você precisa ter permissão para usar essa conta e também segue os termos dessa rede. Você pode desconectar quando quiser.']],
      ['Uso aceitável', ['Não use o KROOPY para violar a lei ou direitos de terceiros, enviar malware, tentar acessar dados de outras pessoas ou atrapalhar o serviço.']],
      ['Disponibilidade', ['Trabalhamos para manter o KROOPY disponível e seus dados seguros, mas o serviço é oferecido “no estado em que se encontra”. Faça backup do que for importante (Configurações → Dados → Exportar backup).']],
      ['Responsabilidade', ['Na medida permitida por lei, não respondemos por danos indiretos ou perda de dados. Nada nestes termos limita seus direitos como consumidor.']],
      ['Encerramento', ['Você pode parar de usar o KROOPY e excluir sua conta a qualquer momento em Conta e sincronização. Podemos suspender contas que violem gravemente estes termos.']],
      ['Lei aplicável', [`Estes termos são regidos pelas leis de ${C['pt-BR']}, sem prejuízo dos direitos do consumidor no seu país. Dúvidas: ${mail}.`]],
    ],
  },
  cookies: {
    title: "Cookies e armazenamento",
    intro: `O ${LEGAL.app} não usa cookies nem rastreadores de publicidade ou de terceiros. Ele usa o armazenamento do dispositivo de que precisa para funcionar; as estatísticas de uso anônimas só são enviadas se você ativá-las.`,
    sections: [
      ['O que fica no seu dispositivo', [
        'IndexedDB: seu espaço de trabalho (registros e arquivos enviados), para o app funcionar offline.',
        'Armazenamento local: preferências (idioma, tema, barra lateral), a fila de sincronização e, se você entrar na conta, sua sessão para continuar conectado; um código de convite do link de um amigo (30 dias); e, só se você permitir as estatísticas de uso, os contadores anônimos do dia até serem enviados.',
        'Cache do service worker: os arquivos do próprio app, para abrir na hora e offline.',
      ]],
      ['Terceiros', ['Nenhum cookie de terceiros é definido. Fontes e ícones são servidos pelo próprio KROOPY.']],
      ['Controle', ['Você pode apagar tudo em Configurações → Dados → Redefinir tudo, ou limpando os dados deste site nas configurações do navegador.']],
    ],
  },
  support: {
    title: "Suporte",
    intro: `Precisa de ajuda com o ${LEGAL.app}? Escreva para ${mail} — costumamos responder em até dois dias úteis.`,
    sections: [
      ['Sincronizar notebook e celular', ['Entre com a mesma conta nos dois (Conta e sincronização). As mudanças aparecem no outro aparelho em segundos; mudanças offline sincronizam quando você se reconecta.']],
      ['Instalar o app', ['iPhone: abra o site no Safari → Compartilhar → Adicionar à Tela de Início. Android: menu → Instalar app. Computador: o ícone de instalar na barra de endereços.']],
      ['Exportar ou excluir seus dados', ['Exportar: Configurações → Dados → Exportar backup. Excluir sua conta e os dados na nuvem: Conta e sincronização → Excluir conta.']],
      ['Mudar o idioma', ['Configurações → Idioma, ou o botão de idioma na barra lateral.']],
    ],
  },
};

const BY_LANG: Record<Lang, Docs> = { en: EN, es: ES, 'pt-BR': PT };
const UPDATED: Record<Lang, string> = { en: 'Last updated', es: 'Última actualización', 'pt-BR': 'Última atualização' };
const BACK: Record<Lang, string> = { en: 'Back to KROOPY', es: 'Volver a KROOPY', 'pt-BR': 'Voltar ao KROOPY' };

export default function LegalPage() {
  const { pathname } = useLocation();
  const key = (pathname.slice(1) || 'privacy') as keyof Docs;
  const doc = BY_LANG[LANG][key] ?? BY_LANG[LANG].privacy;
  const other = (['privacy', 'terms', 'cookies', 'support'] as const).filter((k) => k !== key);
  return (
    <div className="page legal">
      <Link to="/" className="ws__back">
        <ArrowLeft size={15} /> {BACK[LANG]}
      </Link>
      <h1 className="page-title display">
        {doc.title}
        <span className="stop" aria-hidden />
      </h1>
      <p className="subtle legal__date">
        {UPDATED[LANG]}: {LEGAL.updated}
      </p>
      <p className="legal__intro">{doc.intro}</p>
      {doc.sections.map(([h, ps]) => (
        <section key={h} className="legal__section">
          <h2>{h}</h2>
          {ps.length > 1 ? (
            <ul>
              {ps.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          ) : (
            <p>{ps[0]}</p>
          )}
        </section>
      ))}
      <nav className="legal__nav">
        {other.map((k) => (
          <Link key={k} to={`/${k}`} className="link">
            {BY_LANG[LANG][k].title}
          </Link>
        ))}
      </nav>
    </div>
  );
}
