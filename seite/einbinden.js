/* Heizungs-Matrix auf einer anderen Seite einbinden.
 *
 * Auf der einbindenden Seite (z. B. energiewende-oberland.de):
 *
 *   <iframe data-heizungsmatrix
 *     src="https://burgerstiftung-energiewende-oberland.github.io/heizungsmatrix/?eingebettet=1"
 *     title="Heizungs-Matrix: Welches Heizsystem passt zu welchem Haus?"
 *     style="width:100%; height:1400px; border:0;"></iframe>
 *   <script src="https://burgerstiftung-energiewende-oberland.github.io/heizungsmatrix/seite/einbinden.js" defer></script>
 *
 * Das Skript
 *  - passt die Hoehe des Rahmens an den Inhalt an (kein zweiter Scrollbalken),
 *  - meldet der Matrix, welcher Teil des Rahmens sichtbar ist, damit Dialoge
 *    dort erscheinen,
 *  - scrollt die Seite bei Sprunglinks innerhalb der Matrix (Anmerkungen).
 * Ohne das Skript funktioniert der Rahmen auch, dann mit fester Hoehe.
 */
(function () {
  'use strict';

  function rahmen() {
    return Array.prototype.slice.call(document.querySelectorAll('iframe[data-heizungsmatrix]'));
  }

  function ursprung(iframe) {
    try { return new URL(iframe.src, location.href).origin; } catch (f) { return null; }
  }

  function sichtMelden(iframe) {
    var ziel = ursprung(iframe);
    if (!ziel || !iframe.contentWindow) return;
    var r = iframe.getBoundingClientRect();
    var oben = Math.max(0, -r.top);
    var hoehe = Math.max(0, Math.min(window.innerHeight, r.bottom) - Math.max(0, r.top));
    iframe.contentWindow.postMessage({ quelle: 'heizungsmatrix-eltern', typ: 'sicht', oben: oben, hoehe: hoehe }, ziel);
  }

  var geplant = false;
  function alleMelden() {
    if (geplant) return;
    geplant = true;
    requestAnimationFrame(function () { geplant = false; rahmen().forEach(sichtMelden); });
  }

  window.addEventListener('message', function (e) {
    var d = e.data;
    if (!d || d.quelle !== 'heizungsmatrix') return;
    var iframe = rahmen().filter(function (f) { return f.contentWindow === e.source; })[0];
    if (!iframe || e.origin !== ursprung(iframe)) return;

    if (d.typ === 'hoehe' && d.hoehe > 0) {
      iframe.style.height = Math.ceil(d.hoehe) + 'px';
      alleMelden();
    } else if (d.typ === 'springen') {
      var oben = iframe.getBoundingClientRect().top + window.pageYOffset + (Number(d.y) || 0);
      window.scrollTo({ top: Math.max(0, oben - 16), behavior: 'smooth' });
    } else if (d.typ === 'bereit') {
      sichtMelden(iframe);
    }
  });

  window.addEventListener('scroll', alleMelden, { passive: true });
  window.addEventListener('resize', alleMelden);
})();
