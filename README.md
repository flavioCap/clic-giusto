# Clic Giusto

**Quel farmaco online è davvero sicuro?** Clic Giusto risponde in pochi secondi con un semaforo
verde, giallo o rosso, usando solo fonti ufficiali. Progetto per Beautiful Hack 2026,
challenge "Farmaci Online Sicuri: il clic giusto". Non commerciale.

## Cosa fa
- **Verifica il venditore** sull'elenco del Ministero della Salute dei soggetti autorizzati
  alla vendita online di medicinali (1.492 farmacie ed esercizi commerciali).
- **Verifica il farmaco** sull'anagrafica AIFA (regime di fornitura): codice AIC/Minsan,
  nome o principio attivo; sa se serve la ricetta.
- **Riconosce i segnali dei canali illegali**: vendita in chat/social, "senza ricetta",
  promesse miracolose, pagamenti anomali, link accorciati.
- **Legge screenshot e foto** (Gemini o Claude): l'AI legge, il verdetto lo decidono regole fisse.
- **Mappa** delle farmacie autorizzate vicino a te.
- **Testo pronto da condividere**, neutro, con fonti e data.

## Canali
| Canale | Percorso |
| --- | --- |
| Web app | `/` |
| Motore | `POST /api/check` |
| WhatsApp (Twilio) | `POST /api/whatsapp` |
| Telegram | `POST /api/telegram` |
| Telefono (Twilio Voice, voce ElevenLabs opzionale) | `POST /api/voice` |
| Estensione Chrome | cartella `extension/` (Carica estensione non pacchettizzata) |

## Demo
Siti simulati (regola 6 dell'hackathon: nessun sito reale viene accusato), con il farmaco inventato **Fluvenol**:
- https://farmaciadelborgo-demo.vercel.app — farmacia autorizzata (voce simulata nell'elenco) → 🟢
- https://superpillole24-demo.vercel.app — venditore non autorizzato, "senza ricetta", vendita in chat → 🔴
- "Fluvenol" → 🟡 dipende dalla confezione · "Fluvenol Forte 400 mg" → 🔴 serve la ricetta · "AIC 099000011" → 🟢

Sorgenti in `demo-sites/` (pubblicati con `vercel deploy --prod` dalla cartella di ciascun sito).

## Avvio
```bash
npm install
cp .env.example .env.local   # aggiungi le chiavi
npm run dev
```

## Variabili d'ambiente
| Nome | A cosa serve |
| --- | --- |
| `GEMINI_API_KEY` o `ANTHROPIC_API_KEY` | lettura di screenshot e foto (facoltativa) |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` | WhatsApp e telefono, verifica della firma Twilio |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET` | bot Telegram: token di @BotFather e parola segreta del webhook |
| `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID` | voce ElevenLabs al telefono (facoltativa) |
| `SITE_URL` | link al sito nel testo da condividere (facoltativa) |

## Dati e aggiornamento
- `scripts/aggiorna_aifa.py`: scarica l'anagrafica AIFA e rigenera le liste dei farmaci.
- `scripts/coordinate_registro.py`: aggiunge le coordinate (open data del Ministero) all'elenco.
- L'elenco del Ministero si scarica dalla banca dati ufficiale
  (https://www.salute.gov.it/LogoCommercioElettronico/CercaSitoEComm).

## Regole e principi
Non diagnostico, non vende né consiglia farmaci, non confronta prezzi, non accusa siti reali
(la demo usa siti simulati `.demo`), nessun dato salvato. In caso di malessere: 112.

## Licenza
CC BY-NC 4.0 – vedi `LICENSE`.
