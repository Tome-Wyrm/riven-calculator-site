# Brozime's frame builds

For Ability Strength per frame (PLAN.md, section 2). Checked 2026-11-05 against the channel's 2329 uploads and every frame in the wiki's data, matching frame names in titles. A title that doesn't name its frame won't be found.

## Reading the stat panel

- **Arrows:** a row reading `139% > 262%` is previous > new, after a config or mod change. The right-hand number is what the mods on screen give. It may still be a mid-video edit rather than a saved build, so check the tab and whether the number stays.
- **Precision Intensify:** adds 90 Strength to the ability in the 4th slot only, whichever ability that is. A Helminth ability can be subsumed into any slot, so it gets the 90 there. The panel leaves it out: it shows the general Strength total, and this bonus appears only in the ability's hover. In the Sevagoth video he says 145 for everything except Roar, which is at 235, and Roar then reaches 70% (0.3 x 2.35). On Excalibur he says it brings Exalted Blade to effectively 275, which is the panel's 185 + 90. Follie's 139 and 223 and Lavos's 170 add up from their mods without it. Hildryn's 100 and Sirius & Orion's 184 add up once their four Strength shards are counted, and Revenant's 284 with two. Hildryn's video notes two snapshotting quirks: Aegis Storm casting her 1 passes the bonus to it, and Arcane Expertise counts the 90 if the last cast was the 4. Excalibur's 185 is 90 more than its mods give (100 - 60 + 55) with no Strength shards: tested in game on 2026-12-04, his panel counts Precision Intensify (185 with, 95 without; Exalted Blade's damage 250 x 1.85 = 462.5), so his "effectively 275" adds it twice. Hildryn's panel (tested in game, 2026-12-04) stays at 40 without or with it, but her Aegis Storm hover counts it (Damage/Second 200 > 260 with, 80 without: 1.30 vs 0.40). Wukong Prime's panel (tested 2026-12-04, Precision Intensify alone) stays at 100% while Primal Fury's hover reads 300 > 570 (x1.90), so an Exalted 4th isn't the cause. Excalibur is the odd one: a second test on his empty Config C (Precision Intensify alone) shows the panel going 100 > 190 and Exalted Blade 250 > 475, so his panel counts it. Treat that as an Excalibur quirk; other frames' panels leave it out. And Brozime's Hildryn Strength 100 is general Strength (40 + 4 Tau shards). Sirius & Orion's and Revenant's add up without it too; untested. Sevagoth's numbers from Discord, 2026-10-26, with Roar, for a 400% multiplier: Strength 254.02% without Precision Intensify, 216.67% with it (`(1 + 0.5S)(1 + 0.3(S + 0.9)) = 4`, the 0.3 factor being subsumed Roar in the 4th slot). S there is Strength without the 90.

- **What the arrow compares:** the left number is the build the Arsenal was loaded with, the right number the tab being viewed. Backing out and going back in equips the viewed build, which then becomes the left number. Limbo with Succ equipped reads `183 > 178` on Sunder and `183 > 40` on Boxer. Drops are red and rises green.
- **Conditionals:** almost none show on the panel, only those met by base stats. The Arsenal doesn't even count as max energy. So a panel value is a floor, and conditional Strength has to come from the build's mods and arcanes.
- **Snapshotting:** an ability keeps the Strength it was cast with until it expires, and later changes don't reach it (wiki: Snapshotting). So a temporary Strength bonus counts for as long as the ability cast under it lasts.
- **Arcane Bellicose:** +6% Strength per 250 Max Health, up to +72% at 3,000 Health. It is on the panel, at the Health the Arsenal shows, and rises in play with Arcane Blessing. Lavos at 1,600 Health shows 38.
- **Archon Shards:** a colour doesn't name the buff. Crimson can be Strength or Duration, among others, so a crimson count is only a limit.
- **Molt Augmented:** not on the panel at full value. Each kill adds Strength, up to +60 at 250 kills, so Mag's 84 becomes 144.

## Strength confirmed by hand

Checked against the videos on 2026-11-05. Strength / Duration / Efficiency / Range where known.

| Frame | Strength | Note |
|---|---|---|
| Koumei | 100 | The build's value. Her Decrees raise it during a mission (Fortified Will, Brimon's Nerve), so 100 is a floor. |
| Lavos | 206 | From the Prime Access Review, the newer video. The 170 in the 2024 Build Refresh is older. |
| Limbo | 183/155/100/190 Succ, 178/128/100/280 Sunder, 40/50/175/280 Boxer | |
| Loki | 100 | |
| Mag | 84 | Molt Augmented: 144 at 250 kills. |
| Nekros | 144 | |
| Nova | 144 | |
| Nyx | 223 | |
| Temple | 278 | |
| Titania | 169, 244 | |
| Trinity | 183, 243 | |
| Volt | 384 | |
| Wukong | 177 | |
| Xaku | 207 | Molt Augmented: 267 at 250 kills. |

Jade has two builds, Burn the Sky and Config B (1:14). The third tab, Super Murmur, is never opened in the video.

## Grabbed (44)

| Frame | Video |
|---|---|
| Ash | ["Enough Damage" ASH PRIME / Warframe Build Refresh 2026](https://www.youtube.com/watch?v=ZJu_nC0rxWw) |
| Atlas | [Minimal Changes, Maximum Damage - Atlas Prime Build Refresh 2026](https://www.youtube.com/watch?v=N1z3fqZfNJk) |
| Banshee | [Banshee Rework: Two Builds, One That Breaks Things / Warframe](https://www.youtube.com/watch?v=UU3l3Rq4Xyc) |
| Baruuk | [Is It Time for a New Baruuk Augment? - Baruuk Prime Build Refresh 2026](https://www.youtube.com/watch?v=QbTsAtpdtpE) |
| Caliban | [Is Caliban Prime Worth It? Warframe Build Refresh 2026](https://www.youtube.com/watch?v=mwvDP02OtYk) |
| Chroma | [Credit Farmer Chroma Prime - Warframe Build Refresh 2026](https://www.youtube.com/watch?v=zv0AQs_Vqow) |
| Citrine | [Ready for CITRINE PRIME! / Warframe Build Refresh 2026](https://www.youtube.com/watch?v=YbfG2vTew34) |
| Cyte-09 | [Cyte 09 Containment Breach / Warframe Build Refresh](https://www.youtube.com/watch?v=tqUHRmhupMA) |
| Dagath | [Hot Glue Factory Dagath - Warframe Build Refresh](https://www.youtube.com/watch?v=rE1lZMKmQ-s) |
| Dante | [Dante Might Be The Best - Warframe Build Refresh](https://www.youtube.com/watch?v=mVZGFh2mvtI) |
| Ember | [Ember Prime Could Be Better - Warframe Build Refresh 2026](https://www.youtube.com/watch?v=WgZZ-Ev_dR0) |
| Equinox | [Its Been 11 Years Equinox Prime / Warframe Build Refresh 2026](https://www.youtube.com/watch?v=z2IHndnQBLw) |
| Excalibur | [Poster Boy Excalibur Umbra/Prime - Warframe Build Refresh 2026](https://www.youtube.com/watch?v=mdkYd53_r_U) |
| Follie | [Everything to Know About Follie / Warframe Build Update](https://www.youtube.com/watch?v=f83tZHVA-3Y) |
| Frost | [A Million Augments for Frost Prime / Warframe Build Refresh](https://www.youtube.com/watch?v=X2ENUGaXrfA) |
| Gara | [Gara Prime is Back and Better Than Ever / Warframe Build Update](https://www.youtube.com/watch?v=12IOBmqd3H0) |
| Garuda | [Garuda Prime is Dread Ballin' / Warframe Build Update](https://www.youtube.com/watch?v=iPL08_jDp1E) |
| Gauss | [Unlimited HEAT Gauss Prime / Warframe Build Refresh](https://www.youtube.com/watch?v=6dphFaMjpA4) |
| Grendel | [Grendel Prime's Apocalypse Augment / Warframe Build Guide](https://www.youtube.com/watch?v=_OQpA9r2j9k) |
| Gyre | [New Toys for Gyre Prime / Warframe Build Refresh](https://www.youtube.com/watch?v=Xl4gVJdhFug) |
| Hildryn | [Hildryn Prime Doesn't Use Expertise? / Warframe Build Refresh](https://www.youtube.com/watch?v=04WxMRoYNAE) |
| Hydroid | [Warlord Hydroid Prime / Warframe Build Refresh](https://www.youtube.com/watch?v=Kl-rN1rBjJs) |
| Inaros | [INAROS PRIME PERSISTENT AS EVER / Warframe Build Refresh](https://www.youtube.com/watch?v=mDuPuBN5Fdk) |
| Jade | [Jade Light that Burns the Sky / Warframe Build Refresh](https://www.youtube.com/watch?v=GETM5iHn3Do) |
| Kullervo | [Invincible Persistence Kullervo / Warframe Build Refresh](https://www.youtube.com/watch?v=h6T-kj1hktA) |
| Mirage | [Mirage Prime is Fixed! / Warframe Build refresh](https://www.youtube.com/watch?v=ex37vQt6qa4) |
| Narin | [Is Narin Worth It? Full Build Guide & Warframe Review](https://www.youtube.com/watch?v=AsEwOt42vag) |
| Nidus | [New Nidus Rework is Monstrous / Warframe Build Guide](https://www.youtube.com/watch?v=dDavAsWgzlk) |
| Nokko | [NOKKO is THE BEST Warframe of 2025 / Review & Build](https://www.youtube.com/watch?v=MAjj2_JYaZg) |
| Oberon | [Did They Fix Oberon? / Warframe Rework Review](https://www.youtube.com/watch?v=oenw8Fk9kCs) |
| Octavia | [Power of Sound Octavia Prime / Warframe Build Refresh](https://www.youtube.com/watch?v=sfrBs_QWVt4) |
| Oraxia | [The New Best Oraxia Build? / Warframe Build Refresh](https://www.youtube.com/watch?v=krPBoOx0XMM) |
| Protea | [Protea Prime Infinite Casting / Warframe Build Refresh](https://www.youtube.com/watch?v=li7COBOaBhw) |
| Revenant | [Revenant isn't JUST INVINCIBLE / Warframe Build Update](https://www.youtube.com/watch?v=WgHls_aafQ8) |
| Rhino | [Doom Guy Rhino Prime / Warframe Build Refresh & Fashion](https://www.youtube.com/watch?v=x944XngvuEw) |
| Saryn | [Saryn Prime Gets STRONGER / Warframe Build Refresh](https://www.youtube.com/watch?v=t7wvqD7xLiA) |
| Sirius & Orion | [20 Changes Later Sirius & Orion / Warframe Build Refresh 2026](https://www.youtube.com/watch?v=TAid72Kw4lA) |
| Styanax | [Styanax Full Prime Access Warframe Review & Build](https://www.youtube.com/watch?v=zv3C4JcIKa4) |
| Uriel | [Uriel Augmented for a New Playstyle / Warframe Build Guide](https://www.youtube.com/watch?v=nmQDPMR5G6o) |
| Valkyr | [LEVEL CAP Valkyr is BACK / Warframe Build Refresh](https://www.youtube.com/watch?v=hlE3SkuLRv4) |
| Vauban | [Vauban Prime Rework is Decent! / Warframe Build & Review](https://www.youtube.com/watch?v=OdK-FW7L_4M) |
| Voruna | [No Helminth Voruna Prime / Warframe Build Refresh](https://www.youtube.com/watch?v=wy657hL2VfU) |
| Wisp | [WISP PRIME! TOO MANY BUFFS / Warframe Build Refresh](https://www.youtube.com/watch?v=3F3XGRW0G5o) |
| Zephyr | [Zephyr Prime Years Later / Warframe Build Refresh](https://www.youtube.com/watch?v=2X6j1L_fXq0) |

## Not grabbed (22)

The newest standard build video found for each, newest first. Their newer "Recursive Build" videos for Nova and Lavos are left out: gimmick builds using specific weapons and bugged interactions (the user).

| Frame | Newest video found |
|---|---|
| Yareli | [YARELI PRIME ACCESS Review & Builds / Warframe](https://www.youtube.com/watch?v=qarpyj1sSr0) |
| Nezha | [Nezha Prime Gets a POWERFUL New Toy / Warframe Build Update](https://www.youtube.com/watch?v=Cjq-fgzGhvw) |
| Mesa | [Too Many AMAZING Options For Mesa Prime / Warframe Build Update](https://www.youtube.com/watch?v=iyoXzP5zI-o) |
| Ivara | [Is Ivara Prime Worth Playing Today? / Warframe Build Update](https://www.youtube.com/watch?v=t2eJFhSKgB0) |
| Qorvex | [Qorvex Gets a HUGE New Augment Upgrade / Warframe Build Update](https://www.youtube.com/watch?v=YWrWiUkXcXc) |
| Titania | [Discovering the MOST EFFECTIVE Titania Prime / Warframe Build Update](https://www.youtube.com/watch?v=Re6sKheAT44) |
| Khora | [Influence Khora Prime is Incredible Despite What You've Heard / Warframe Build Refresh](https://www.youtube.com/watch?v=j7RtQJ2gmdE) |
| Wukong | [S Tier Wukong Prime has RETURNED / Warframe Build Update 2025](https://www.youtube.com/watch?v=0TjEGwAJyNI) |
| Temple | [Temple and Flare are INCREDIBLY interesting / Warframe Review Build](https://www.youtube.com/watch?v=vuhK84Btu1Q) |
| Lavos | [Is Lavos Prime Worth The GRIND? / Full Prime Access Review](https://www.youtube.com/watch?v=FCmk9jPY6Fw), or [VALENCE FORMATION LAVOS / Warframe 2024 Builds Refresh](https://www.youtube.com/watch?v=UdVHWNFU0qY) |
| Mag | [BREACH BOMBER AOI! / Mag Prime Warframe Builds 2025](https://www.youtube.com/watch?v=xE6KjdLcljU) |
| Volt | [Ready for INFINITY? / Volt Prime Warframe Builds 2025!](https://www.youtube.com/watch?v=O7bX1gZ_RKQ) |
| Trinity | [Changed...but is it BETTER? / Warframe Trinity Rework Review](https://www.youtube.com/watch?v=8-O8jE4sxfY) |
| Nyx | [The POWER of Eleanor / Nyx Rework Review Warframe](https://www.youtube.com/watch?v=On5sbhxijv8) |
| Xaku | [Xaku Prime is BROKEN / Best Build Update for 2024](https://www.youtube.com/watch?v=GcBF9Skleo8) |
| Koumei | [Koumei is a BUST! / Warframe Review & Build](https://www.youtube.com/watch?v=QCWxUQXiCRc) |
| Nova | [Nova Rework DOMINATES / Warframe Build Refresh](https://www.youtube.com/watch?v=aMwnWdgbzII) |
| Sevagoth | [RED MAGE SEVAGOTH PRIME / Warframe Build Refresh](https://www.youtube.com/watch?v=NTA5x_b25vc) |
| Nekros | [PROTECT NEKROS / Warframe 2022 Build Refresh](https://www.youtube.com/watch?v=5_h7_IsvUjk) |
| Loki | [OLD MAN LOKI / 2022 Warframe Build Refresh](https://www.youtube.com/watch?v=0gQ8dlc6K0w) |
| Limbo | [RIFTY LIMBO / 2022 Warframe Build Refresh](https://www.youtube.com/watch?v=G7jCAwLVKvA) |
| Harrow | [FARMER HARROW / Warframe 2022 Build Refresh](https://www.youtube.com/watch?v=Hi16HLCG5jQ) |
