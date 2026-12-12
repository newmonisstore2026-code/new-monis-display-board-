# Maggona TEST web player

Deploy only index.html and sw.js at https://monis-etv.tastycrown129.chatgpt.site/ . No account or branch parameters. This player is public. Only publish media suitable for anyone with the link to view. The nm-etv-test function uses server-side credentials to sign paths from a fixed Maggona test playlist for 120 seconds. The bucket stays private. Offline devices can keep downloaded copies. The endpoint excludes future items and expired items. Offline devices need connectivity to retrieve newly active items.

In ETV use a separate vertical draft, select Web and size it to fill the display. Paste the URL and confirm. Preview before sending. Do not send a test feed to a production terminal. Production approval and a distinct production source are required. Device support depends on HTTPS, JavaScript, CORS, muted autoplay, and persistent storage for offline use.

## Maggona display candidate

Use /maggona/ for the separate display draft. The nm-etv-maggona endpoint reads one explicitly selected immutable playlist revision via selected.sql. Later TEST publications never change this selection. Keep the referenced media available. Changing the selected revision requires a separate approved release. This is a fixed selection, not a live subscription to the rehearsal lane. Preserve the current ETV program as a rollback option before any switch.
