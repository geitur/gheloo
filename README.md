# User Database fix voor Gheloo

Leet heeft in december het pakket met de spelers in een kamer veranderd. Daardoor logde de
User Database bijna niemand meer en kon de Room Inspector geen meubels meer inspawnen.
Deze 3 bestanden lossen beide op. Voor Gheloo 2.6.6 t/m 2.6.10.

## Installeren (Windows)

1. Download [userdatabase-fix.zip](https://github.com/geitur/gheloo/raw/userdatabase-fix/userdatabase-fix.zip) en pak hem uit.
2. Open je gheloo-map (de map waar `manifest.json` in staat).
3. Sleep de mappen `core` en `extensions` uit de zip in die map en kies **Bestanden vervangen**.
4. Ga naar `chrome://extensions`, klik bij Gheloo op het herlaad-pijltje en ververs Leet.

Alleen deze 3 bestanden worden vervangen, de rest van je map blijft zoals hij is:

- `core/parsers.js`
- `core/supabase.js`
- `extensions/fun/user-database.js`

**Mac:** sleep niet de hele mappen, want Finder vervangt dan de volledige map. Kopieer de 3
bestanden een voor een naar dezelfde plek.
