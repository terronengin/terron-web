/**
 * <head> içinde çalışan küçük betik: ?tema=… veya kayıtlı tema (localStorage "terron_tema"),
 * sayfa çizilmeden önce <html data-tema> olarak uygulanır. Böylece açık tema seçen kullanıcı
 * sayfa açılırken bir anlık koyu ekran görmez. (Sunucu bileşeninden kullanıldığı için
 * "use client" dosyasında değil, burada duruyor.)
 */
export const THEME_BOOT_SCRIPT = `(function(){try{var a=["gece","fildisi","zumrut"];var u=new URLSearchParams(location.search).get("tema");var s=localStorage.getItem("terron_tema");var t=a.indexOf(u)>-1?u:(a.indexOf(s)>-1?s:"gece");document.documentElement.setAttribute("data-tema",t);}catch(e){}})();`;
