import { intro, tip } from './model'
export const languages: Record<string, string> = {
  ru: 'Русский',
  en: 'English',
  uk: 'Українська',
  de: 'Deutsch',
  es: 'Español',
  fr: 'Français',
  it: 'Italiano',
  tr: 'Türkçe',
}
const codes = Object.keys(languages)
const selected = localStorage.getItem('share-lang') || 'ru'
export const lang = codes.includes(selected) ? selected : 'ru'
document.documentElement.lang = lang
const table = new Map<string, string[]>()
export function t(source: string, to = lang) {
  return table.get(source)?.[codes.indexOf(to)] || source
}
table.set(intro, [
  intro,
  'Welcome to Share! 👋\n\nWe’ll post news and tips about the latest features here.',
  'Ласкаво просимо до Share! 👋\n\nТут ми розповідатимемо про нові функції та ділитимемося порадами.',
  'Willkommen bei Share! 👋\n\nHier stellen wir neue Funktionen vor und teilen Tipps.',
  '¡Te damos la bienvenida a Share! 👋\n\nAquí publicaremos novedades y consejos.',
  'Bienvenue sur Share ! 👋\n\nRetrouvez ici les nouveautés et nos conseils.',
  'Ti diamo il benvenuto su Share! 👋\n\nQui troverai novità e consigli.',
  'Share’a hoş geldin! 👋\n\nBurada yeni özellikleri ve ipuçlarını paylaşacağız.',
])
table.set(tip, [
  tip,
  'Chat reactions 💙\n\nDouble-tap a message to leave a heart. Long-press or right-click for more reactions.',
  'Реакції в чатах 💙\n\nДвічі торкніться повідомлення, щоб поставити сердечко. Затисніть його або клацніть правою кнопкою, щоб вибрати іншу реакцію.',
  'Reaktionen 💙\n\nTippe doppelt auf eine Nachricht, um ein Herz zu senden. Für andere Reaktionen halte sie gedrückt oder klicke mit der rechten Maustaste.',
  'Reacciones 💙\n\nToca dos veces un mensaje para enviar un corazón. Mantén pulsado o haz clic derecho para elegir otra reacción.',
  'Réactions 💙\n\nTouchez deux fois un message pour envoyer un cœur. Appuyez longuement ou faites un clic droit pour choisir une autre réaction.',
  'Reazioni 💙\n\nTocca due volte un messaggio per mettere un cuore. Tieni premuto o fai clic con il tasto destro per altre reazioni.',
  'Tepkiler 💙\n\nKalp bırakmak için mesaja iki kez dokun. Diğer tepkiler için basılı tut veya sağ tıkla.',
])
const rows = `Введите имя пользователя|Enter your username|Введіть ім’я користувача|Benutzernamen eingeben|Escribe tu nombre de usuario|Saisissez votre identifiant|Inserisci il nome utente|Kullanıcı adını gir
Для входа или создания аккаунта|Sign in or create an account|Для входу або реєстрації|Anmelden oder Konto erstellen|Inicia sesión o crea una cuenta|Connectez-vous ou créez un compte|Accedi o crea un account|Giriş yap veya hesap oluştur
Имя пользователя|Username|Ім’я користувача|Benutzername|Nombre de usuario|Identifiant|Nome utente|Kullanıcı adı
Продолжить|Continue|Продовжити|Weiter|Continuar|Continuer|Continua|Devam et
Войти|Sign in|Увійти|Anmelden|Iniciar sesión|Se connecter|Accedi|Giriş yap
Войти по QR-коду|Sign in with QR code|Увійти за QR-кодом|Mit QR-Code anmelden|Acceder con código QR|Connexion par code QR|Accedi con codice QR|QR koduyla giriş yap
Вход по QR-коду|QR sign-in|Вхід за QR-кодом|QR-Anmeldung|Acceso por QR|Connexion par QR|Accesso QR|QR ile giriş
Войти по имени|Sign in with username|Увійти за ім’ям|Mit Benutzernamen anmelden|Acceder con nombre|Connexion par identifiant|Accedi con nome utente|Kullanıcı adıyla giriş yap
Обновить код|Refresh code|Оновити код|Code erneuern|Actualizar código|Actualiser le code|Aggiorna codice|Kodu yenile
Отсканируйте код на устройстве, где уже открыт Share, и подтвердите вход.|Scan with a device signed in to Share and confirm.|Відскануйте код на пристрої з відкритим Share і підтвердьте вхід.|Scanne den Code mit einem bei Share angemeldeten Gerät und bestätige.|Escanea desde un dispositivo con tu sesión de Share abierta y confirma.|Scannez avec un appareil connecté à Share et confirmez.|Scansiona con un dispositivo connesso a Share e conferma.|Share açık olan cihazla kodu tara ve onayla.
Придумайте пароль|Create a password|Придумайте пароль|Passwort erstellen|Crea una contraseña|Créez un mot de passe|Crea una password|Şifre oluştur
Введите пароль для входа|Enter your password|Введіть пароль|Passwort eingeben|Escribe tu contraseña|Saisissez votre mot de passe|Inserisci la password|Şifreni gir
Изменить имя пользователя|Change username|Змінити ім’я користувача|Benutzernamen ändern|Cambiar nombre de usuario|Changer d’identifiant|Cambia nome utente|Kullanıcı adını değiştir
Код владельца|Owner code|Код власника|Inhabercode|Código del propietario|Code du propriétaire|Codice proprietario|Sahip kodu
Пароль|Password|Пароль|Passwort|Contraseña|Mot de passe|Password|Şifre
Скрыть|Hide|Сховати|Ausblenden|Ocultar|Masquer|Nascondi|Gizle
Показать|Show|Показати|Anzeigen|Mostrar|Afficher|Mostra|Göster
Не менее 8 символов|At least 8 characters|Щонайменше 8 символів|Mindestens 8 Zeichen|Mínimo 8 caracteres|8 caractères minimum|Almeno 8 caratteri|En az 8 karakter
Ваш профиль|Your profile|Ваш профіль|Dein Profil|Tu perfil|Votre profil|Il tuo profilo|Profilin
Создать аккаунт|Create account|Створити акаунт|Konto erstellen|Crear cuenta|Créer un compte|Crea account|Hesap oluştur
Имя|Name|Ім’я|Name|Nombre|Nom|Nome|Ad
О себе|About me|Про себе|Über mich|Sobre mí|À propos de moi|Su di me|Hakkımda
Свободно|Available|Вільно|Verfügbar|Disponible|Disponible|Disponibile|Kullanılabilir
Проверяем…|Checking…|Перевіряємо…|Wird geprüft…|Comprobando…|Vérification…|Verifica…|Kontrol ediliyor…
Имя уже занято|Username taken|Ім’я вже зайняте|Name vergeben|Nombre ocupado|Identifiant pris|Nome occupato|Ad alınmış
От 3 до 24 символов. Начните с латинской буквы.|3–24 characters. Start with a Latin letter.|3–24 символи. Почніть із латинської літери.|3–24 Zeichen. Mit einem lateinischen Buchstaben beginnen.|3–24 caracteres. Empieza por una letra latina.|3 à 24 caractères. Commencez par une lettre latine.|3–24 caratteri. Inizia con una lettera latina.|3–24 karakter. Latin harfiyle başla.
На этом устройстве уже создан аккаунт|An account was already created on this device|На цьому пристрої вже створено акаунт|Auf diesem Gerät wurde bereits ein Konto erstellt|Ya se creó una cuenta en este dispositivo|Un compte a déjà été créé sur cet appareil|È già stato creato un account su questo dispositivo|Bu cihazda zaten bir hesap oluşturuldu
Неверное имя или пароль|Incorrect username or password|Хибне ім’я або пароль|Name oder Passwort falsch|Usuario o contraseña incorrectos|Identifiant ou mot de passe incorrect|Nome o password errati|Ad veya şifre yanlış
Это имя канала или группы|This name belongs to a channel or group|Це назва каналу або групи|Kanal- oder Gruppenname|Es el nombre de un canal o grupo|Ce nom correspond à un canal ou groupe|Nome di un canale o gruppo|Bu bir kanal veya grup adı
Введите имя пользователя. Если оно свободно, задайте пароль и оформите профиль.|Enter a username. If available, choose a password and set up your profile.|Введіть ім’я. Якщо воно вільне, задайте пароль та оформте профіль.|Gib einen freien Namen ein und erstelle Passwort und Profil.|Escribe un nombre libre y configura tu contraseña y tu perfil.|Choisissez un identifiant libre, puis un mot de passe et un profil.|Scegli un nome disponibile, poi una password e un profilo.|Boş bir ad seç, ardından şifre ve profil oluştur.
В этом браузере можно создать один аккаунт. Войти в существующий можно с другого устройства.|Create one account per browser. You can sign in from other devices.|Один акаунт на браузер. Входити можна й з інших пристроїв.|Ein Konto pro Browser. Anmeldung auch von anderen Geräten.|Una cuenta por navegador. Puedes entrar desde otros dispositivos.|Un compte par navigateur. Connexion possible sur d’autres appareils.|Un account per browser. Puoi accedere da altri dispositivi.|Tarayıcı başına bir hesap. Başka cihazlardan giriş yapabilirsin.
Все|All|Усі|Alle|Todos|Tous|Tutti|Tümü
Новые|Unread|Нові|Ungelesen|Nuevos|Non lus|Nuovi|Yeni
Каналы|Channels|Канали|Kanäle|Canales|Canaux|Canali|Kanallar
Контакты|Contacts|Контакти|Kontakte|Contactos|Contacts|Contatti|Kişiler
Звонки|Calls|Дзвінки|Anrufe|Llamadas|Appels|Chiamate|Aramalar
Чаты|Chats|Чати|Chats|Chats|Discussions|Chat|Sohbetler
Настройки|Settings|Налаштування|Einstellungen|Ajustes|Réglages|Impostazioni|Ayarlar
Найти|Search|Знайти|Suchen|Buscar|Rechercher|Cerca|Ara
Поиск|Search|Пошук|Suche|Buscar|Recherche|Ricerca|Ara
Выберите чат или начните новый|Select a chat or start a new one|Виберіть чат або почніть новий|Chat wählen oder neu beginnen|Selecciona o inicia un chat|Choisissez ou créez une discussion|Scegli o avvia una chat|Bir sohbet seç veya başlat
Помощь|Help|Допомога|Hilfe|Ayuda|Aide|Aiuto|Yardım
Язык приложения|Language|Мова застосунку|Sprache|Idioma|Langue|Lingua|Dil
Мой профиль|My profile|Мій профіль|Mein Profil|Mi perfil|Mon profil|Il mio profilo|Profilim
Пригласить друзей|Invite friends|Запросити друзів|Freunde einladen|Invitar amigos|Inviter des amis|Invita amici|Arkadaş davet et
Уведомления|Notifications|Сповіщення|Mitteilungen|Notificaciones|Notifications|Notifiche|Bildirimler
Безопасность|Security|Безпека|Sicherheit|Seguridad|Sécurité|Sicurezza|Güvenlik
Устройства|Devices|Пристрої|Geräte|Dispositivos|Appareils|Dispositivi|Cihazlar
Активные сеансы|Active sessions|Активні сеанси|Aktive Sitzungen|Sesiones activas|Sessions actives|Sessioni attive|Etkin oturumlar
Это устройство|This device|Цей пристрій|Dieses Gerät|Este dispositivo|Cet appareil|Questo dispositivo|Bu cihaz
Завершить другие сеансы|End other sessions|Завершити інші сеанси|Andere Sitzungen beenden|Cerrar otras sesiones|Fermer les autres sessions|Chiudi altre sessioni|Diğer oturumları kapat
Оформление|Appearance|Оформлення|Darstellung|Apariencia|Apparence|Aspetto|Görünüm
Сочетания клавиш|Shortcuts|Сполучення клавіш|Tastenkürzel|Atajos|Raccourcis|Scorciatoie|Kısayollar
О приложении|About|Про застосунок|Über Share|Acerca de|À propos|Informazioni|Hakkında
Выйти из аккаунта|Sign out|Вийти з акаунта|Abmelden|Cerrar sesión|Déconnexion|Esci|Çıkış
Сохранить|Save|Зберегти|Speichern|Guardar|Enregistrer|Salva|Kaydet
Назад|Back|Назад|Zurück|Atrás|Retour|Indietro|Geri
Отмена|Cancel|Скасувати|Abbrechen|Cancelar|Annuler|Annulla|İptal
Закрыть|Close|Закрити|Schließen|Cerrar|Fermer|Chiudi|Kapat
Удалить|Delete|Видалити|Löschen|Eliminar|Supprimer|Elimina|Sil
Новый чат|New chat|Новий чат|Neuer Chat|Nuevo chat|Nouvelle discussion|Nuova chat|Yeni sohbet
Создать канал|Create channel|Створити канал|Kanal erstellen|Crear canal|Créer un canal|Crea canale|Kanal oluştur
Создать группу|Create group|Створити групу|Gruppe erstellen|Crear grupo|Créer un groupe|Crea gruppo|Grup oluştur
Название|Name|Назва|Name|Nombre|Nom|Nome|Ad
Описание|Description|Опис|Beschreibung|Descripción|Description|Descrizione|Açıklama
Истории|Stories|Історії|Storys|Historias|Stories|Storie|Hikâyeler
Моя история|My story|Моя історія|Meine Story|Mi historia|Ma story|La mia storia|Hikâyem
Добавить историю|Add story|Додати історію|Story hinzufügen|Añadir historia|Ajouter une story|Aggiungi storia|Hikâye ekle
Опубликовать|Publish|Опублікувати|Veröffentlichen|Publicar|Publier|Pubblica|Yayınla
Просмотры|Views|Перегляди|Aufrufe|Vistas|Vues|Visualizzazioni|Görüntüleme
Сообщение|Message|Повідомлення|Nachricht|Mensaje|Message|Messaggio|Mesaj
Новые сообщения|New messages|Нові повідомлення|Neue Nachrichten|Mensajes nuevos|Nouveaux messages|Nuovi messaggi|Yeni mesajlar
Избранное|Saved messages|Збережене|Gespeichertes|Guardados|Messages enregistrés|Salvati|Kayıtlı mesajlar
Сегодня|Today|Сьогодні|Heute|Hoy|Aujourd’hui|Oggi|Bugün
Вчера|Yesterday|Вчора|Gestern|Ayer|Hier|Ieri|Dün
Нет сообщений|No messages|Немає повідомлень|Keine Nachrichten|Sin mensajes|Aucun message|Nessun messaggio|Mesaj yok
В сети|Online|У мережі|Online|En línea|En ligne|Online|Çevrimiçi
в сети|online|у мережі|online|en línea|en ligne|online|çevrimiçi
не в сети|offline|не в мережі|offline|sin conexión|hors ligne|offline|çevrimdışı
Ответить|Reply|Відповісти|Antworten|Responder|Répondre|Rispondi|Yanıtla
Копировать|Copy|Копіювати|Kopieren|Copiar|Copier|Copia|Kopyala
Переслать|Forward|Переслати|Weiterleiten|Reenviar|Transférer|Inoltra|İlet
Изменить|Edit|Змінити|Bearbeiten|Editar|Modifier|Modifica|Düzenle
Закрепить|Pin|Закріпити|Anheften|Fijar|Épingler|Fissa|Sabitle
Перевести|Translate|Перекласти|Übersetzen|Traducir|Traduire|Traduci|Çevir
Оригинал|Original|Оригінал|Original|Original|Original|Originale|Orijinal
Светлая тема|Light theme|Світла тема|Helles Design|Tema claro|Thème clair|Tema chiaro|Açık tema
Анимации|Animations|Анімації|Animationen|Animaciones|Animations|Animazioni|Animasyonlar
Текст|Text|Текст|Text|Texto|Texte|Testo|Metin
Звонок|Call|Дзвінок|Anruf|Llamada|Appel|Chiamata|Arama
Видео|Video|Відео|Video|Vídeo|Vidéo|Video|Video
Звук|Sound|Звук|Ton|Sonido|Son|Audio|Ses
Завершить|End|Завершити|Beenden|Finalizar|Terminer|Termina|Bitir
Принять|Accept|Прийняти|Annehmen|Aceptar|Accepter|Accetta|Kabul et
Группа|Group|Група|Gruppe|Grupo|Groupe|Gruppo|Grup
Участники|Members|Учасники|Mitglieder|Miembros|Membres|Membri|Üyeler
Медиа|Media|Медіа|Medien|Multimedia|Médias|Media|Medya
Файлы|Files|Файли|Dateien|Archivos|Fichiers|File|Dosyalar
Голосовые|Voice|Голосові|Sprachmemos|Audios|Vocaux|Vocali|Sesler
Ссылки|Links|Посилання|Links|Enlaces|Liens|Link|Bağlantılar
Подключение…|Connecting…|Підключення…|Verbinden…|Conectando…|Connexion…|Connessione…|Bağlanıyor…`
for (const row of rows.split('\n')) {
  const words = row.split('|')
  table.set(words[0], words)
}
