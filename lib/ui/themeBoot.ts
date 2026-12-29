/**
 * Sayfa çizilmeden önce <html data-tema> yazar (tema "yanıp sönmesin").
 * Rev.02/06: iki tema (gunduz | gece), varsayılan gunduz; eski kayıtlar eşlenir.
 */
// prettier-ignore
export const THEME_BOOT_SCRIPT = `(function(){try{var m={gunduz:"gunduz",gece:"gece",fildisi:"gunduz",zumrut:"gece"};var u=new URLSearchParams(location.search).get("tema");var s=localStorage.getItem("terron_tema");var t=m[u]||m[s]||"gunduz";document.documentElement.setAttribute("data-tema",t);}catch(e){document.documentElement.setAttribute("data-tema","gunduz");}})();`;
