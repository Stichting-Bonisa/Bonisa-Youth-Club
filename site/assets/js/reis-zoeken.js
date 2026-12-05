// Search participants by name on /ontmoetingsreis/. Without JavaScript the
// search box stays hidden and every participant is listed.
(() => {
  const vak = document.querySelector("[data-reis-zoek]");
  const lijst = document.querySelector("[data-reis-lijst]");
  if (!vak || !lijst) return;
  const invoer = vak.querySelector("input");
  const geen = document.querySelector("[data-reis-geen]");
  const kaarten = [...lijst.querySelectorAll("[data-naam]")];
  // "Anne-Marie" and "annemarie" match; accents are ignored ("é" = "e").
  const gewoon = (tekst) => tekst.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
  vak.hidden = false;
  invoer.addEventListener("input", () => {
    const zoek = gewoon(invoer.value);
    let aantal = 0;
    for (const kaart of kaarten) {
      const past = gewoon(kaart.dataset.naam).includes(zoek);
      kaart.hidden = !past;
      if (past) aantal++;
    }
    geen.textContent = aantal ? "" : `Geen deelnemer gevonden met "${invoer.value.trim()}". Controleer de spelling of bekijk alle deelnemers door het zoekvak leeg te maken.`;
  });
})();
