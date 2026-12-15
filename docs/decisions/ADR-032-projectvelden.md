# ADR 032 — Projectvelden en invoerregels

De vier kernvelden identificeren het project en bepalen zijn plaats en status. Twaalf aanvullende ingebouwde velden en de eigen projectvelden komen samen in één geordende lijst. De projectfiche, het eigenschappenpaneel en Portfolio lezen deze lijst uit dezelfde applicatieservice. Een eigen veld houdt zijn eigen UUID, type en waarden. De volgorde van de fiche staat los van de kolomvolgorde van elke weergave.

Bij een volledige bewerking gelden alle verplichte velden. In de structuur blijft snelle invoer met alleen een naam mogelijk. Bij een celwijziging geldt de verplichting voor de gewijzigde cel. De bestaande inhoudelijke projectcontroles blijven actief. Een reeks wijzigingen wordt eerst in haar geheel gecontroleerd. Een opgeslagen portfolioweergave blijft bewaard als een veld uitgeschakeld wordt. De weergave negeert de onbeschikbare kolom, filter en sortering zolang die zijn uitgeschakeld.

De bestaande projectkeuzelijsten gebruiken we ook voor een vaste lijst. Een verwijderde regel wordt inactief. Bij herstel blijven ID en technische sleutel behouden. Een hernoeming in de lijst is een nieuwe keuze en laat bestaande projectteksten intact. Lijstwijzigingen vragen expliciet opslaan. Voor eigen keuzelijsten met bestaande waarden blijven de strengere beschermingen van ADR 021 gelden.

Zie [JSON-contract](../json-contract.md) en [Objecten en velden](../objecten-en-velden.md).
