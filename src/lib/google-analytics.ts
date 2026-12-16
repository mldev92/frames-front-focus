/** Выбор посетителя в баннере cookie: «analytics» — согласие на аналитику. */
export const COOKIE_CHOICE_KEY = "o100-cookie-consent-preview-v1";

// Существующий ресурс владельца; просмотры SPA учитываются Enhanced Measurement.
// GA4 загружается только после согласия на аналитические cookie (баннер в подвале):
// при «Принять все» баннер вызывает window.o100LoadAnalytics(), при следующих визитах
// согласие читается из localStorage.
export const GOOGLE_ANALYTICS_BOOTSTRAP = `(function(){
  if(location.hostname!=="optika100.com"&&location.hostname!=="www.optika100.com")return;
  window.o100LoadAnalytics=function(){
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
  };
  try{if(localStorage.getItem("${COOKIE_CHOICE_KEY}")!=="analytics")return;}catch(_error){return;}
  window.o100LoadAnalytics();
})();`;
