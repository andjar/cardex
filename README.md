# Cardex — Familiens Kortspill & Poengtavle (♠ ♥ ♣ ♦)

**Cardex** er en mobilvennlig poengtavle og statistikkside for kortspill i familien (inkludert **Åttekamp** med støtte for både vanlig **52-kortstokk** og utvidet **60-kortstokk med 11 og 12**).

Appen kjører som en ren statisk nettside på **GitHub Pages** og bruker et delt **Google Regneark i Google Drive** som database — pluss full **lokal offline-modus** med synkroniseringskø slik at ingen poeng går tapt på hytta.

---

## Høydepunkter
- **Fleksibel regelmotor**: Definer kortspill med faste runder (som *Åttekamp*) eller åpne runder (*Vri åtter*, *500 / Rummy*). Støtter teller × poengfaktor (`+1/stikk`, `+4/dronning`, `-1/kløver`), flere underfelter (*Kabal*: `Pass` + `Kort igjen`), valgfri repetisjonsrunde (R7 viser automatisk hvem som ligger sist og skal velge!), og fri poengføring.
- **52-kort og 60-kortstokk (med 11 & 12)**: Ett-trykks valg ved spillstart oppdaterer automatisk forventet antall stikk (`kortstokk ÷ spillere`), antall kløver (`13` vs. `15`), og forklarer avvik dersom restkort ligger til side.
- **Giverrotasjon rundt bordet**: Velg sittererekkefølge med klokka og første giver — Cardex viser automatisk hvem som er `🃏 Giver` i hver runde.
- **Live visning & overtakelse mellom mobiler**: Poeng synkroniseres etter hver runde til fanen `ActiveMatch` i Google Regnearket. Andre rundt bordet kan følge live-poengtavlen på sin mobil eller trykke **«Ta over føringen»** hvis en mobil går tom for strøm.
- **Rik statistikk**: Seiersprosent, poeng- og formkurver, innbyrdes oppgjør (Head-to-Head), snitt per runde i Åttekamp, hvilken disiplin som velges oftest i Runde 7, rekorder tagget med antall spillere/kortstokk, og feed med morsomme rundenotater.

---

## Lokal utvikling

```bash
npm install
npm test
npm run dev
```

Bygg produksjonspakke:

```bash
npm run build
```

---

## Oppsett av Google Drive / Google Regneark (4 minutter, gratis)

Cardex bruker det **ikke-sensitive** OAuth-scopet `https://www.googleapis.com/auth/drive.file` sammen med **Google Picker API**. Det betyr at du kan sette OAuth-skjermen rett til **In Production** uten manuell e-postliste for testbrukere og uten «Google hasn't verified this app»-advarsel.

1. Gå til [Google Cloud Console](https://console.cloud.google.com/) og opprett et prosjekt.
2. Aktiver **Google Sheets API** og **Google Picker API** under *APIs & Services → Library*.
3. Gå til *OAuth consent screen*:
   - Velg **External**, fyll inn appnavn (`Cardex`), og legg kun til scopet `https://www.googleapis.com/auth/drive.file`.
   - Klikk **Publish App** (*In Production*).
4. Gå til *Credentials*:
   - Opprett en **OAuth 2.0 Client ID** (type *Web application*). Legg til din GitHub Pages-adresse (f.eks. `https://andjar.github.io`) og evt. `http://localhost:5173` under **Authorized JavaScript origins**.
   - Opprett en **API Key** og begrens den til **Google Picker API** (og HTTP referrer `https://andjar.github.io/*`).
5. **Valgfritt (anbefalt for 0 oppsett på familiens mobiler)**:
   - Legg inn `VITE_GOOGLE_CLIENT_ID` og `VITE_GOOGLE_API_KEY` under *Settings → Secrets and variables → Actions → Variables* i GitHub-repoet.
   - Alternativt kan du lime dem inn under **Lagring** i appen og trykke **«Kopier ferdig oppsettlenke til familien»**.
6. Én person trykker **«Opprett nytt familieregneark i Google Drive»** i Cardex og deler regnearket med familien i Google Drive. De andre logger inn i Cardex og velger det delte arket én gang via **«Velg delt regneark fra Google Drive»**.
