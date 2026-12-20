# Audervia tweede kandidatensite

Gebruik alleen deze map op de branch audervia-kandidaten-neon voor een afzonderlijke Node-webservice. De oorspronkelijke site gebruikt main. Voeg de branch niet samen voor publicatie.

- Maak een leeg Neon-project in de EU aan. Gebruik een eigen databasegebruiker die in de lege database tabellen kan maken.
- Stel DATABASE_URL in op de directe Neon-verbindings-URL. Gebruik voor ADMIN_PASSWORD een nieuw willekeurig wachtwoord van minimaal 16 tekens en voor APP_SECRET een onafhankelijk willekeurig geheim van minimaal 32 tekens. Bewaar deze uitsluitend in de beveiligde omgevingsvariabelen van de tweede service.
- Gebruik Node 24, npm install en npm start. De server maakt av2_forms en av2_limits aan. Cv en formulier worden in één transactie opgeslagen. Verwijderen in beheer verwijdert beide. Houd de opslagruimte en de bewaartermijn zelf in de gaten.
- Gebruik één serverinstantie. Beheersessies verlopen na 30 minuten of bij herstart. Na 8 mislukte inlogpogingen binnen 15 minuten blokkeert de server tijdelijk nieuwe logins.
- npm test gebruikt met DATABASE_URL tijdelijke Neon-tabellen binnen een teruggedraaide transactie en anders een lokale testdatabase. Controleer vóór gebruik op de nieuwe server ook een proefinschrijving, beheer en verwijdering in Neon.
- Per 24 uur zijn 300 inzendingen toegestaan, per e-mailadres 3 per 48 uur. Een pdf mag maximaal 5 MiB zijn.
