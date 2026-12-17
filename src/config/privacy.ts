import type { Language } from '@/stores/prefs';
import { brand } from './brand.ts';

type Section = { title: string; body: string };

// Describes what the code really does. Update it, and `privacyUpdated`, when data starts going somewhere new.
export const privacyUpdated = '2026-12-17';

const { name } = brand;

export const privacy: Record<Language, { intro: string; sections: Section[] }> = {
  en: {
    intro: `${name} reads your receipts and shows where your money goes. This page explains what data that takes, who handles it and how to delete it. There are no ads and no tracking, and your data is never sold.`,
    sections: [
      {
        title: 'What we keep',
        body: [
          '• Account: your email and an encrypted form of your password.',
          '• Profile: your name, country and city, if you enter them, plus language, currency, theme and budgets.',
          '• Purchases: receipt photos or PDFs and what is read from them (shop, date, products, prices), and expenses you type in. A photo shows everything printed on the receipt, which can include a loyalty card number or the last digits of a bank card.',
          '• Your shopping list.',
          '• Results made for you: cheaper offers and monthly summaries.',
          '• Error reports: when something in the app breaks, the technical error, app version and phone system. Numbers and email addresses are removed from the error text first.',
        ].join('\n'),
      },
      {
        title: 'What we use but don’t keep',
        body: [
          '• Approximate location, only if you allow it: rounded to about 1 km and used to look for cheaper shops nearby.',
          '• Assistant chat: your questions and the answers are cleared when you leave the chat.',
          '• Camera, photos and files: only what you take, choose or share with the app.',
        ].join('\n'),
      },
      {
        title: 'Google Gemini',
        body: [
          'The smart features use Google’s Gemini service. It receives only what each one needs:',
          '• Scanning: the receipt photo or PDF.',
          '• Cheaper offers and the cheapest shop for your shopping list: only the product names. The names on your list are sent while the list is open, so the cheapest shop is ready when you ask. Your location stays out of it: the app looks up shops near you in the official price list itself.',
          '• Monthly summary: product names and percentages, without amounts.',
          '• Assistant: your question, your purchases from the last 12 months with amounts, your budgets, repeating expenses, city and country.',
          'Your name and email are not added to these requests. Google handles the data under its Gemini API terms and may process it outside your country. When an answer needs a web search, Google keeps the request and the answer for 30 days.',
        ].join('\n'),
      },
      {
        title: 'Other services',
        body: [
          '• Supabase stores accounts, receipts and photos for us, on servers in London, United Kingdom.',
          '• An email provider delivers messages about your account, such as confirming your address or a new password.',
          '• Frankfurter supplies exchange rates. The request contains nothing about you, but like any website it sees your internet address.',
          '• OpenFreeMap supplies the map of cheaper shops (map data © OpenStreetMap contributors). Its servers see your internet address and which part of the map is shown, which is around you.',
        ].join('\n'),
      },
      {
        title: 'Why we may use your data',
        body: 'We need your account and purchases to provide the app you signed up for. Camera, location and notifications are used only with your permission, which you can withdraw in your phone’s settings. Error reports are used because we have a legitimate interest in keeping the app working.',
      },
      {
        title: 'How long we keep it',
        body: 'Until you delete it. You can delete single receipts at any time. Profile → Delete account removes your account, receipts, photos and settings for good. Copies in our hosting provider’s backups, if there are any, disappear when those backups expire.',
      },
      {
        title: 'Security',
        body: 'Data travels encrypted. Each account can open only its own receipts and photos, and your sign-in is kept in your phone’s secure storage.',
      },
      {
        title: 'Your rights',
        body: 'You can see and correct your data in the app and delete it yourself. You can also ask us for a copy, or ask us to limit or stop using it. If you think we got something wrong, you can complain to your data protection authority. In Bulgaria that is the Commission for Personal Data Protection (cpdp.bg).',
      },
      { title: 'Age', body: `${name} is for people aged 18 or over.` },
      { title: 'Changes', body: 'If this policy changes, the new version will appear here with a new date. We will tell you in the app about important changes.' },
    ],
  },
  bg: {
    intro: `${name} разчита бележките ви и показва къде отиват парите ви. Тук пише какви данни са нужни за това, кой ги обработва и как да ги изтриете. Няма реклами и проследяване и данните ви никога не се продават.`,
    sections: [
      {
        title: 'Какво пазим',
        body: [
          '• Профил: имейлът ви и паролата ви в криптиран вид.',
          '• Лични настройки: име, държава и град, ако ги въведете, както и език, валута, тема и бюджети.',
          '• Покупки: снимките или PDF файловете на бележките и разчетеното от тях (магазин, дата, продукти, цени), както и разходите, които въвеждате сами. На снимката се вижда всичко отпечатано на бележката, включително номер на клиентска карта или последните цифри на банкова карта, ако ги има.',
          '• Вашият списък за пазаруване.',
          '• Резултати, направени за вас: по-евтини оферти и месечни обзори.',
          '• Доклади за грешки: когато нещо в приложението се повреди, пазим техническата грешка, версията на приложението и системата на телефона. Преди това от текста на грешката се махат числата и имейл адресите.',
        ].join('\n'),
      },
      {
        title: 'Какво използваме, без да пазим',
        body: [
          '• Приблизително местоположение, само ако разрешите: закръглено до около 1 км, за търсене на по-евтини магазини наблизо.',
          '• Чат с асистента: въпросите и отговорите се изчистват, когато излезете от чата.',
          '• Камера, снимки и файлове: само това, което снимате, изберете или споделите с приложението.',
        ].join('\n'),
      },
      {
        title: 'Google Gemini',
        body: [
          'Умните функции използват услугата Gemini на Google. Тя получава само нужното за всяка от тях:',
          '• Сканиране: снимката или PDF файла на бележката.',
          '• По-евтини оферти и най-евтиният магазин за списъка за пазаруване: само имената на продуктите. Имената от списъка се изпращат, докато той е отворен, за да е готов най-евтиният магазин, когато го потърсите. Местоположението ви не участва: приложението само търси магазините около вас в официалния списък с цени.',
          '• Месечен обзор: имена на продукти и проценти, без суми.',
          '• Асистент: въпроса ви, покупките ви от последните 12 месеца със сумите, бюджетите, повтарящите се разходи, града и държавата ви.',
          'Името и имейлът ви не се добавят към тези заявки. Google обработва данните според условията на Gemini API и може да го прави извън вашата държава. Когато за отговора е нужно търсене в интернет, Google пази заявката и отговора 30 дни.',
        ].join('\n'),
      },
      {
        title: 'Други услуги',
        body: [
          '• Supabase съхранява профилите, бележките и снимките вместо нас, на сървъри в Лондон, Великобритания.',
          '• Доставчик на имейл изпраща съобщенията за профила ви, например за потвърждаване на адреса или нова парола.',
          '• Frankfurter дава валутните курсове. Заявката не съдържа нищо за вас, но като всеки сайт той вижда интернет адреса ви.',
          '• OpenFreeMap дава картата с по-евтините магазини (картни данни © сътрудниците на OpenStreetMap). Сървърите му виждат интернет адреса ви и коя част от картата се показва, а тя е около вас.',
        ].join('\n'),
      },
      {
        title: 'На какво основание',
        body: 'Профилът и покупките ви са ни нужни, за да работи приложението, за което сте се регистрирали. Камерата, местоположението и известията се ползват само с ваше разрешение, което можете да оттеглите от настройките на телефона. Докладите за грешки ползваме, защото имаме легитимен интерес приложението да работи добре.',
      },
      {
        title: 'Колко дълго',
        body: 'Докато не ги изтриете. Отделни бележки можете да триете по всяко време. Профил → Изтриване на профила премахва завинаги профила, бележките, снимките и настройките ви. Ако има копия в резервните архиви на доставчика ни, те изчезват, когато архивите изтекат.',
      },
      {
        title: 'Сигурност',
        body: 'Данните се предават криптирани. Всеки профил може да отваря само своите бележки и снимки, а входът ви се пази в защитената памет на телефона.',
      },
      {
        title: 'Вашите права',
        body: 'Можете да виждате и поправяте данните си в приложението и да ги изтриете сами. Можете също да поискате копие от тях или да поискате да ограничим или спрем използването им. Ако смятате, че сме сгрешили, можете да подадете жалба до Комисията за защита на личните данни (cpdp.bg) или до органа във вашата държава.',
      },
      { title: 'Възраст', body: `${name} е за хора на 18 или повече години.` },
      { title: 'Промени', body: 'Ако политиката се промени, новата версия ще се появи тук с нова дата. За важни промени ще ви кажем в приложението.' },
    ],
  },
};
