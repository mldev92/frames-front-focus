// Аналитика включается у всех посетителей; баннер cookie только уведомляет
// (решение дизайнера 16.12.2026: «Гугл аналитика и Яндекс Метрика должны включаться
// вне зависимости от согласия пользователя»).

// Существующий ресурс владельца; просмотры SPA учитываются Enhanced Measurement.
export const GOOGLE_ANALYTICS_BOOTSTRAP = `(function(){
  if(location.hostname!=="optika100.com"&&location.hostname!=="www.optika100.com")return;
  if(document.getElementById("o100-ga4"))return;
  window.dataLayer=window.dataLayer||[];
  window.gtag=window.gtag||function(){window.dataLayer.push(arguments);};
  window.gtag("js",new Date());
  window.gtag("config","G-167W399Z32");
  var script=document.createElement("script");
  script.id="o100-ga4";
  script.async=true;
  script.src="https://www.googletagmanager.com/gtag/js?id=G-167W399Z32";
  document.head.appendChild(script);
})();`;

// Счётчик Метрики старого сайта (те же параметры, что на страницах Битрикса). Переходы
// внутри React-сайта отправляются отдельными хитами из корневого маршрута.
export const YANDEX_METRIKA_ID = 47843477;
export const YANDEX_METRIKA_BOOTSTRAP = `(function(m,e,t,r,i){
  if(location.hostname!=="optika100.com"&&location.hostname!=="www.optika100.com")return;
  m[i]=m[i]||function(){(m[i].a=m[i].a||[]).push(arguments)};
  m[i].l=1*new Date();
  for(var j=0;j<e.scripts.length;j++){if(e.scripts[j].src===r)return;}
  var k=e.createElement(t),a=e.getElementsByTagName(t)[0];
  k.async=1;k.src=r;a.parentNode.insertBefore(k,a);
  m[i](${YANDEX_METRIKA_ID},"init",{webvisor:true,clickmap:true,ecommerce:"dataLayer",accurateTrackBounce:true,trackLinks:true});
})(window,document,"script","https://mc.yandex.ru/metrika/tag.js","ym");`;
