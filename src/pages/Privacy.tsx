import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { usePrefs } from '../contexts/PrefsContext';

/** Operator contact for privacy requests. */
const CONTACT_EMAIL = 'support@wajba.dz';

type Section = { h: string; p: string[] };
type Copy = { title: string; updated: string; intro: string; sections: Section[] };

const COPY: Record<'en' | 'fr' | 'ar', Copy> = {
  en: {
    title: 'Privacy Policy',
    updated: 'Last updated: December 2026',
    intro:
      'WAJBA connects customers, restaurants and independent delivery professionals (Livreurs) in Algeria. This policy explains what data the WAJBA website and the WAJBA Customer and WAJBA Livreur mobile apps collect, why, and your choices.',
    sections: [
      {
        h: 'Data we collect',
        p: [
          'Account data: name, email address, phone number and password (stored hashed by our authentication provider). Livreurs also provide restaurant details such as commercial register (RC) number, address, phone and photos.',
          'Orders and activity: your orders, items, delivery address, notes, reviews, favorites, notifications and support tickets.',
          'Location: if you allow it, your device location is used while the app is open to find nearby restaurants, calculate distance and delivery fees, and fill in your address. Customers and Livreurs can also choose a point on a map. We do not track your location in the background.',
          'Delivery tracking: while a Livreur is delivering one of your orders (picked up / on the way) and the Livreur app is open, the Livreur’s position is sent to our servers so you can see it on a map. Only the latest position is kept and it is deleted when the order is delivered.',
          'Photos: only images you choose to upload (restaurant, offer or review photos).',
          'Notification token: if you allow notifications, a device token so we can send order updates.',
          'Coupons: the coupon codes you use and the discount applied to each order.',
        ],
      },
      {
        h: 'How we use it',
        p: [
          'To create and secure your account, process and deliver orders, show nearby offers, send order notifications, handle support requests and prevent fraud and abuse.',
          'To calculate prices, delivery fees and commissions on our servers. We do not sell your personal data and do not use it for third-party advertising.',
        ],
      },
      {
        h: 'Who receives it',
        p: [
          'The restaurant and Livreur handling your order see your name, phone number, delivery address and order details, only for that order.',
          'Service providers that run the platform: Supabase (database, authentication, file storage), Vercel (hosting and API), Expo (push notification delivery) Geoapify (WAJBA Customer app: map tiles, address search and turning map coordinates into an address; it receives the text you type, the coordinates and the map area you view, plus your IP address as part of the request), OpenStreetMap Nominatim (same purpose in the Livreur app) and the OSRM routing service (Livreurs only: when a Livreur taps “Show route”, their current position and the delivery point are sent to compute the road route). They process data only to provide their service.',
        ],
      },
      {
        h: 'Retention and your rights',
        p: [
          'We keep your data while your account is active and as long as needed for orders, accounting and dispute handling. Customers can delete their account directly in the app (Profile → Delete my account); this removes your profile, addresses, favorites, notifications, support tickets, device tokens and coupon records. Order records (including delivery details) may be kept for accounting and dispute handling, and reviews you left may remain without your name. You may also ask to access or correct your data, and you can turn off location and notification permissions in your device settings at any time.',
          'Payment is currently cash on delivery; we do not collect card details.',
        ],
      },
      {
        h: 'Security and children',
        p: [
          'Data is protected with access controls (row-level security), encrypted connections and server-side validation. No system is perfectly secure, so please use a strong, unique password.',
          'WAJBA is not intended for children under 13.',
        ],
      },
      {
        h: 'Contact',
        p: ['For privacy requests, use Support inside the app (Profile → Support)' + (CONTACT_EMAIL ? ` or write to ${CONTACT_EMAIL}.` : '.')],
      },
    ],
  },
  fr: {
    title: 'Politique de confidentialité',
    updated: 'Dernière mise à jour : décembre 2026',
    intro:
      'WAJBA met en relation clients, restaurants et livreurs indépendants en Algérie. Cette politique explique les données collectées par le site WAJBA et les applications mobiles WAJBA Customer et WAJBA Livreur, pourquoi, et vos choix.',
    sections: [
      {
        h: 'Données collectées',
        p: [
          'Compte : nom, e-mail, numéro de téléphone et mot de passe (stocké haché par notre fournisseur d’authentification). Les livreurs fournissent aussi les informations du restaurant : numéro de registre de commerce (RC), adresse, téléphone et photos.',
          'Commandes et activité : commandes, articles, adresse de livraison, notes, avis, favoris, notifications et demandes d’assistance.',
          'Localisation : avec votre autorisation, la position de l’appareil est utilisée pendant l’utilisation de l’application pour trouver les restaurants proches, calculer la distance et les frais de livraison et remplir l’adresse. Vous pouvez aussi choisir un point sur la carte. Aucun suivi en arrière-plan.',
          'Suivi de livraison : pendant qu’un livreur livre votre commande (récupérée / en route) et que l’application livreur est ouverte, sa position est envoyée à nos serveurs pour que vous la voyiez sur une carte. Seule la dernière position est conservée et elle est supprimée à la livraison.',
          'Photos : uniquement les images que vous choisissez d’envoyer (restaurant, offre ou avis).',
          'Jeton de notification : si vous l’autorisez, un identifiant d’appareil pour vous envoyer les mises à jour de commande.',
          'Coupons : les codes utilisés et la réduction appliquée à chaque commande.',
        ],
      },
      {
        h: 'Utilisation',
        p: [
          'Créer et sécuriser votre compte, traiter et livrer les commandes, afficher les offres proches, envoyer des notifications, traiter l’assistance et prévenir la fraude et les abus.',
          'Les prix, frais de livraison et commissions sont calculés sur nos serveurs. Nous ne vendons pas vos données et ne les utilisons pas pour de la publicité tierce.',
        ],
      },
      {
        h: 'Destinataires',
        p: [
          'Le restaurant et le livreur qui traitent votre commande voient votre nom, téléphone, adresse de livraison et le détail de la commande, uniquement pour cette commande.',
          'Prestataires techniques : Supabase (base de données, authentification, stockage), Vercel (hébergement et API), Expo (envoi des notifications) Geoapify (application WAJBA Customer : fonds de carte, recherche d’adresse et conversion des coordonnées en adresse ; il reçoit le texte saisi, les coordonnées, la zone de carte affichée et votre adresse IP lors de la requête), OpenStreetMap Nominatim (même usage dans l’application Livreur) et le service d’itinéraires OSRM (livreurs uniquement : lorsqu’un livreur touche « Voir l’itinéraire », sa position actuelle et le point de livraison sont envoyés pour calculer l’itinéraire).',
        ],
      },
      {
        h: 'Conservation et vos droits',
        p: [
          'Nous conservons vos données tant que votre compte est actif et aussi longtemps que nécessaire pour les commandes, la comptabilité et les litiges. Les clients peuvent supprimer leur compte directement dans l’application (Profil → Supprimer mon compte) : cela efface votre profil, adresses, favoris, notifications, demandes d’assistance, jetons d’appareil et coupons utilisés. Les commandes (y compris les détails de livraison) peuvent être conservées pour la comptabilité et les litiges, et vos avis peuvent subsister sans votre nom. Vous pouvez aussi demander l’accès ou la rectification de vos données, et désactiver la localisation et les notifications dans les réglages de votre appareil.',
          'Le paiement se fait actuellement à la livraison ; nous ne collectons pas de données de carte bancaire.',
        ],
      },
      {
        h: 'Sécurité et enfants',
        p: [
          'Les données sont protégées par des contrôles d’accès (sécurité au niveau des lignes), des connexions chiffrées et une validation côté serveur. Aucun système n’est infaillible : utilisez un mot de passe fort et unique.',
          'WAJBA n’est pas destiné aux enfants de moins de 13 ans.',
        ],
      },
      {
        h: 'Contact',
        p: ['Pour toute demande, utilisez l’assistance dans l’application (Profil → Assistance)' + (CONTACT_EMAIL ? ` ou écrivez à ${CONTACT_EMAIL}.` : '.')],
      },
    ],
  },
  ar: {
    title: 'سياسة الخصوصية',
    updated: 'آخر تحديث: ديسمبر 2026',
    intro:
      'تربط WAJBA بين الزبائن والمطاعم وعمال التوصيل المستقلين (Livreurs) في الجزائر. توضّح هذه السياسة البيانات التي يجمعها موقع WAJBA وتطبيقا WAJBA Customer وWAJBA Livreur، وسبب جمعها، وخياراتك.',
    sections: [
      {
        h: 'البيانات التي نجمعها',
        p: [
          'بيانات الحساب: الاسم والبريد الإلكتروني ورقم الهاتف وكلمة المرور (تُخزَّن مشفّرة لدى مزوّد المصادقة). ويقدّم الـ Livreur أيضاً بيانات المطعم مثل رقم السجل التجاري والعنوان والهاتف والصور.',
          'الطلبات والنشاط: الطلبات والعناصر وعنوان التوصيل والملاحظات والتقييمات والمفضّلة والإشعارات وتذاكر الدعم.',
          'الموقع: بموافقتك يُستخدم موقع جهازك أثناء فتح التطبيق للعثور على المطاعم القريبة وحساب المسافة ورسوم التوصيل وتعبئة العنوان. يمكنك أيضاً اختيار نقطة على الخريطة. لا نتتبّع موقعك في الخلفية.',
          'تتبع التوصيل: أثناء قيام الـ Livreur بتوصيل طلبك (تم الاستلام / في الطريق) وتطبيق الـ Livreur مفتوح، يُرسَل موقعه إلى خوادمنا لتراه على الخريطة. يُحفَظ آخر موقع فقط ويُحذف عند تسليم الطلب.',
          'الصور: فقط الصور التي تختار رفعها (صور المطعم أو العرض أو التقييم).',
          'رمز الإشعارات: إذا سمحت بالإشعارات، رمز للجهاز لنرسل لك تحديثات الطلب.',
          'القسائم: رموز القسائم التي تستعملها والخصم المطبّق على كل طلب.',
        ],
      },
      {
        h: 'كيف نستخدمها',
        p: [
          'لإنشاء حسابك وحمايته، ومعالجة الطلبات وتوصيلها، وعرض العروض القريبة، وإرسال إشعارات الطلب، ومعالجة طلبات الدعم، ومنع الاحتيال وإساءة الاستخدام.',
          'تُحسب الأسعار ورسوم التوصيل والعمولات على خوادمنا. لا نبيع بياناتك الشخصية ولا نستخدمها للإعلانات من أطراف أخرى.',
        ],
      },
      {
        h: 'من يستلمها',
        p: [
          'يرى المطعم وعامل التوصيل اللذان يعالجان طلبك اسمك ورقم هاتفك وعنوان التوصيل وتفاصيل الطلب، لهذا الطلب فقط.',
          'مزوّدو الخدمات التقنية: Supabase (قاعدة البيانات والمصادقة وتخزين الملفات)، وVercel (الاستضافة وواجهة البرمجة)، وExpo (إرسال الإشعارات)، وGeoapify (تطبيق WAJBA Customer: خرائط البلاطات والبحث عن العناوين وتحويل الإحداثيات إلى عنوان؛ يستلم النص الذي تكتبه والإحداثيات ومنطقة الخريطة المعروضة وعنوان IP ضمن الطلب)، وOpenStreetMap Nominatim (للغرض نفسه في تطبيق Livreur)، وخدمة المسارات OSRM (للـ Livreur فقط: عند الضغط على «عرض المسار» يُرسَل موقعه الحالي ونقطة التسليم لحساب مسار الطريق).',
        ],
      },
      {
        h: 'الاحتفاظ بالبيانات وحقوقك',
        p: [
          'نحتفظ ببياناتك ما دام حسابك نشطاً وبقدر ما يلزم للطلبات والمحاسبة وحل النزاعات. يمكن للزبون حذف حسابه مباشرة من التطبيق (الملف الشخصي ← حذف حسابي)، فيُمحى ملفك الشخصي وعناوينك ومفضّلتك وإشعاراتك وتذاكر الدعم ورموز الجهاز وسجلات القسائم. وقد تُحفَظ سجلات الطلبات (بما فيها تفاصيل التوصيل) لأغراض المحاسبة وحل النزاعات، وقد تبقى تقييماتك دون اسمك. ويمكنك أيضاً طلب الاطلاع على بياناتك أو تصحيحها، ويمكنك إيقاف إذن الموقع والإشعارات من إعدادات جهازك في أي وقت.',
          'الدفع حالياً عند الاستلام، ولا نجمع بيانات البطاقات المصرفية.',
        ],
      },
      {
        h: 'الأمان والأطفال',
        p: [
          'تُحمى البيانات بضوابط وصول (أمان على مستوى الصفوف) واتصالات مشفّرة وتحقق من جهة الخادم. لا يوجد نظام آمن تماماً، لذلك استخدم كلمة مرور قوية وفريدة.',
          'WAJBA غير موجّه للأطفال دون 13 عاماً.',
        ],
      },
      {
        h: 'التواصل',
        p: ['لأي طلب يخص الخصوصية، استخدم الدعم داخل التطبيق (الملف الشخصي ← الدعم)' + (CONTACT_EMAIL ? ` أو راسل ${CONTACT_EMAIL}.` : '.')],
      },
    ],
  },
};

export default function Privacy() {
  const { lang, t } = usePrefs();
  const c = COPY[(lang as 'en' | 'fr' | 'ar') in COPY ? (lang as 'en' | 'fr' | 'ar') : 'en'];
  return (
    <div className="mx-auto max-w-3xl pt-4 md:pt-8">
      <Link to="/about" className="inline-flex items-center gap-1 text-sm font-semibold text-zinc-500">
        <ArrowLeft className="size-4 rtl:rotate-180" /> {t('Back')}
      </Link>
      <h1 className="mt-3 font-display text-3xl font-bold tracking-tight">{c.title}</h1>
      <p className="mt-1 text-xs text-zinc-500">{c.updated}</p>
      <p className="mt-4 leading-relaxed text-zinc-600 dark:text-zinc-300">{c.intro}</p>
      {c.sections.map((s) => (
        <section key={s.h} className="mt-6">
          <h2 className="font-display text-lg font-semibold">{s.h}</h2>
          {s.p.map((para, i) => (
            <p key={i} className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">{para}</p>
          ))}
        </section>
      ))}
    </div>
  );
}
