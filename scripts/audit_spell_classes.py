"""Audit of the class tags in backend/src/main/resources/spells.json.

Run from the repository root:

    python scripts/audit_spell_classes.py          # report only
    python scripts/audit_spell_classes.py --write  # fix spells.json and
                                                   # write docs/zlatopryady/spell-audit.md

What it checks and fixes:

1. Spells of SRD 5.1 (scripts/srd-spell-lists.json) get exactly the classes
   of the SRD lists, plus the official optional additions for the warlock
   and the sorcerer (EXPANDED below), since the GM uses those lists.
2. Spells outside SRD keep their tags, except the corrections in
   NON_SRD_CLASSES (official class lists of the books they come from).
3. Missing spells are added (NEW_SPELLS): the SRD spells the catalogue did
   not have and the warlock and sorcerer cantrips and 1st-level spells.
   Descriptions are one-line summaries in our own words.
4. Russian names follow the GM's reference (RENAMES).
5. Levels follow SRD where they differ (LEVEL_FIXES).

The report lists every change as «заклинание: было → стало».
"""

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SPELLS = ROOT / "backend" / "src" / "main" / "resources" / "spells.json"
SRD = ROOT / "scripts" / "srd-spell-lists.json"
REPORT = ROOT / "docs" / "zlatopryady" / "spell-audit.md"

CLASSES = ["BARD", "CLERIC", "DRUID", "PALADIN", "RANGER", "SORCERER", "WARLOCK", "WIZARD"]
CLASS_RU = {
    "BARD": "бард", "CLERIC": "жрец", "DRUID": "друид", "PALADIN": "паладин",
    "RANGER": "следопыт", "SORCERER": "чародей", "WARLOCK": "колдун", "WIZARD": "волшебник",
}

# SRD names that our catalogue keeps under the full name.
ALIASES = {
    "Acid Arrow": "acid-arrow",
    "Arcane Hand": "bigbys-hand",
    "Arcane Sword": "mordenkainens-sword",
    "Arcanist's Magic Aura": "nystuls-magic-aura",
    "Black Tentacles": "evards-black-tentacles",
    "Faithful Hound": "mordenkainens-faithful-hound",
    "Floating Disk": "tensers-floating-disk",
    "Freezing Sphere": "otilukes-freezing-sphere",
    "Hideous Laughter": "tashas-hideous-laughter",
    "Instant Summons": "drawmijs-instant-summons",
    "Irresistible Dance": "ottos-irresistible-dance",
    "Magnificent Mansion": "mordenkainens-magnificent-mansion",
    "Private Sanctum": "mordenkainens-private-sanctum",
    "Resilient Sphere": "otilukes-resilient-sphere",
    "Secret Chest": "leomunds-secret-chest",
    "Telepathic Bond": "rarys-telepathic-bond",
    "Tiny Hut": "leomunds-tiny-hut",
}

# Official optional additions to the class lists for SRD spells: the
# warlock and sorcerer ones in full (the GM's reference lists include them),
# and the ones the catalogue already had for other classes.
EXPANDED = {
    "RANGER": ["entangle"],
    "SORCERER": [
        "grease", "flame-blade", "flaming-sphere", "magic-weapon", "vampiric-touch",
        "fire-shield", "bigbys-hand", "flesh-to-stone", "otilukes-freezing-sphere", "demiplane",
    ],
    "WARLOCK": ["mislead", "planar-binding", "teleportation-circle", "gate", "weird"],
}

# Spells outside SRD whose tags were wrong.
NON_SRD_CLASSES = {
    "tashas-caustic-brew": ["SORCERER", "WIZARD"],
    "tashas-mind-whip": ["SORCERER", "WIZARD"],
    "cloud-of-daggers": ["BARD", "SORCERER", "WARLOCK", "WIZARD"],
    "dream-of-the-blue-veil": ["BARD", "SORCERER", "WARLOCK", "WIZARD"],
    "feign-death": ["BARD", "CLERIC", "DRUID", "WIZARD"],
    "summon-beast": ["DRUID", "RANGER"],
    "summon-elemental": ["DRUID", "RANGER", "WIZARD"],
    "summon-celestial": ["CLERIC", "PALADIN"],
}

LEVEL_FIXES = {"find-steed": 2}

# Russian names as in the GM's reference, for the warlock and sorcerer lists
# (and so that «Сон», «Проклятие» and «Воскрешение» no longer name two
# different spells).
RENAMES = {
    "acid-splash": "Брызги кислоты",
    "alter-self": "Смена обличья",
    "animate-objects": "Оживление вещей",
    "arcane-gate": "Магические врата",
    "blade-ward": "Защита от оружия",
    "blight": "Усыхание",
    "blindness-deafness": "Глухота/слепота",
    "blur": "Размытый образ",
    "burning-hands": "Огненные ладони",
    "chain-lightning": "Пляшущая молния",
    "chill-touch": "Леденящее прикосновение",
    "chromatic-orb": "Цветной шарик",
    "clairvoyance": "Подсматривание",
    "cloud-of-daggers": "Облако кинжалов",
    "cloudkill": "Облако смерти",
    "color-spray": "Сверкающие брызги",
    "confusion": "Смятение",
    "contact-other-plane": "Связь с иным миром",
    "create-undead": "Сотворение нежити",
    "crown-of-madness": "Корона безумия",
    "delayed-blast-fireball": "Замедленный огненный шар",
    "detect-thoughts": "Обнаружение мыслей",
    "dimension-door": "Переносящая дверь",
    "disintegrate": "Распад",
    "dominate-monster": "Подчинение чудовища",
    "dream": "Вещий сон",
    "enhance-ability": "Улучшение характеристики",
    "enthrall": "Речь златоуста",
    "expeditious-retreat": "Поспешное отступление",
    "eyebite": "Разящее око",
    "false-life": "Псевдожизнь",
    "fear": "Ужас",
    "flame-blade": "Горящий клинок",
    "flaming-sphere": "Пылающий шар",
    "fog-cloud": "Туманное облако",
    "forcecage": "Узилище",
    "glibness": "Находчивость",
    "grease": "Скольжение",
    "hallucinatory-terrain": "Мираж",
    "hex": "Сглаз",
    "hold-monster": "Удержание чудовища",
    "ice-storm": "Град",
    "illusory-script": "Невидимое письмо",
    "incendiary-cloud": "Воспламеняющаяся туча",
    "magic-circle": "Магический круг",
    "magic-weapon": "Магическое оружие",
    "major-image": "Образ",
    "mass-suggestion": "Множественное внушение",
    "message": "Сообщение",
    "mirror-image": "Отражения",
    "mislead": "Фальшивый двойник",
    "move-earth": "Движение почвы",
    "otilukes-freezing-sphere": "Отилюков ледяной шар",
    "phantasmal-force": "Воображаемая сила",
    "plane-shift": "Уход в иной мир",
    "planar-binding": "Планарные узы",
    "power-word-stun": "Слово силы: ошеломление",
    "prismatic-spray": "Радужные брызги",
    "protection-from-energy": "Защита от энергии",
    "raise-dead": "Оживление",
    "reverse-gravity": "Изменение тяготения",
    "revivify": "Возрождение",
    "scorching-ray": "Палящий луч",
    "scrying": "Наблюдение",
    "seeming": "Притворство",
    "shatter": "Дребезги",
    "shocking-grasp": "Электрошок",
    "sleep": "Усыпление",
    "sleet-storm": "Метель",
    "spider-climb": "Паук",
    "sunburst": "Солнечный ожог",
    "thunderwave": "Волна грома",
    "true-strike": "Меткий удар",
    "vampiric-touch": "Прикосновение вампира",
    "water-breathing": "Подводное дыхание",
    "witch-bolt": "Ведьмин снаряд",
}

CAST = {
    "1 action": "1 действие", "1 bonus action": "1 бонусное действие",
    "1 reaction": "1 реакция", "1 minute": "1 минута", "10 minutes": "10 минут",
    "1 hour": "1 час",
}
DUR = {
    "Instantaneous": "мгновенная", "1 round": "1 раунд", "1 minute": "1 минута",
    "10 minutes": "10 минут", "1 hour": "1 час", "8 hours": "8 часов", "24 hours": "24 часа",
    "Until dispelled": "пока не рассеется", "Special": "особая",
    "Instantaneous or 1 hour": "мгновенная или 1 час",
    "Concentration, up to 1 round": "концентрация, до 1 раунда",
    "Concentration, up to 1 minute": "концентрация, до 1 минуты",
    "Concentration, up to 10 minutes": "концентрация, до 10 минут",
    "Concentration, up to 1 hour": "концентрация, до 1 часа",
    "Concentration, up to 8 hours": "концентрация, до 8 часов",
    "Concentration, up to 24 hours": "концентрация, до 24 часов",
    "Concentration, up to 1 day": "концентрация, до 1 дня",
}
COMP = {"V": "В", "S": "С", "M": "М"}


def rng_ru(rng):
    if rng == "Self":
        return "на себя"
    if rng == "Touch":
        return "касание"
    if rng == "Unlimited":
        return "без ограничений"
    if rng == "Sight":
        return "в пределах видимости"
    if rng == "Special":
        return "особая"
    m = re.fullmatch(r"Self \((\d+)-foot (radius|cone|line|cube)\)", rng)
    if m:
        shape = {"radius": "радиус", "cone": "конус", "line": "линия", "cube": "куб"}[m.group(2)]
        return f"на себя ({shape} {m.group(1)} фт)"
    m = re.fullmatch(r"(\d+) feet", rng)
    if m:
        return f"{m.group(1)} фт"
    m = re.fullmatch(r"(\d+) miles?", rng)
    if m:
        n = int(m.group(1))
        return f"{n} миля" if n == 1 else f"{n} миль"
    raise ValueError(rng)


def spell(sid, name, level, school, cast, rng, comp, dur, classes, name_ru, desc, desc_ru):
    return {
        "id": sid,
        "name": name,
        "level": level,
        "description": desc,
        "castingTime": cast,
        "castingTimeRu": CAST[cast],
        "range": rng,
        "rangeRu": rng_ru(rng),
        "components": comp,
        "componentsRu": ", ".join(COMP[c] for c in comp.split(", ")),
        "duration": dur,
        "durationRu": DUR[dur],
        "nameRu": name_ru,
        "descriptionRu": desc_ru,
        "classes": classes,
        "school": school,
    }


A, B, R = "1 action", "1 bonus action", "1 reaction"
INST = "Instantaneous"
C1 = "Concentration, up to 1 minute"
C10 = "Concentration, up to 10 minutes"
C1H = "Concentration, up to 1 hour"

NEW_SPELLS = [
    # Cantrips: warlock and sorcerer.
    spell("eldritch-blast", "Eldritch Blast", 0, "evocation", A, "120 feet", "V, S", INST, ["WARLOCK"],
          "Мистический заряд",
          "A crackling beam of force strikes a creature; at higher levels you loose more beams.",
          "Луч потрескивающей силы бьёт в существо; с ростом уровня вы выпускаете больше лучей."),
    spell("magic-stone", "Magic Stone", 0, "transmutation", B, "Touch", "V, S", "1 minute", ["DRUID", "WARLOCK"],
          "Волшебный камень",
          "Charge up to three pebbles so they hit like sling bullets driven by magic.",
          "Зарядите до трёх камешков, и они бьют как пули пращи, пущенные магией."),
    spell("infestation", "Infestation", 0, "conjuration", A, "30 feet", "V, S, M", INST,
          ["DRUID", "SORCERER", "WARLOCK", "WIZARD"],
          "Нашествие",
          "A swarm of tiny vermin bites a creature and drives it a few steps in a random direction.",
          "Рой мелких тварей кусает существо и гонит его на несколько шагов в случайную сторону."),
    spell("frostbite", "Frostbite", 0, "evocation", A, "60 feet", "V, S", INST,
          ["DRUID", "SORCERER", "WARLOCK", "WIZARD"],
          "Обморожение",
          "Numbing frost forms on a creature, hurting it and making its next weapon attack falter.",
          "Цепенящий иней ранит существо, и его следующая атака оружием слабеет."),
    spell("toll-the-dead", "Toll the Dead", 0, "necromancy", A, "60 feet", "V, S", INST,
          ["CLERIC", "WARLOCK", "WIZARD"],
          "Погребальный звон",
          "A mournful bell rings near a creature and harms it, more so if it is already wounded.",
          "Скорбный колокол звучит возле существа и ранит его, сильнее, если оно уже ранено."),
    spell("thunderclap", "Thunderclap", 0, "evocation", A, "Self (5-foot radius)", "S", INST,
          ["BARD", "DRUID", "SORCERER", "WARLOCK", "WIZARD"],
          "Раскат грома",
          "A burst of thunder around you hurts every creature next to you.",
          "Удар грома вокруг вас ранит каждое существо рядом с вами."),
    spell("create-bonfire", "Create Bonfire", 0, "conjuration", A, "60 feet", "V, S", C1,
          ["DRUID", "SORCERER", "WARLOCK", "WIZARD"],
          "Сотворение костра",
          "Kindle a magical bonfire on the ground that burns whoever stands in it.",
          "Разожгите на земле волшебный костёр, который обжигает всякого, кто в нём стоит."),
    spell("control-flames", "Control Flames", 0, "transmutation", A, "60 feet", "S", "Instantaneous or 1 hour",
          ["DRUID", "SORCERER", "WIZARD"],
          "Власть над огнём",
          "Make a small fire grow, dim, change colour or take simple shapes.",
          "Заставьте небольшой огонь разрастись, притухнуть, сменить цвет или принять простую форму."),
    spell("mold-earth", "Mold Earth", 0, "transmutation", A, "30 feet", "S", "Instantaneous or 1 hour",
          ["DRUID", "SORCERER", "WIZARD"],
          "Лепка земли",
          "Dig, shape or colour a patch of loose earth, or make it hard to cross.",
          "Копайте, лепите или красьте участок рыхлой земли, или сделайте его труднопроходимым."),
    spell("shape-water", "Shape Water", 0, "transmutation", A, "30 feet", "S", "Instantaneous or 1 hour",
          ["DRUID", "SORCERER", "WIZARD"],
          "Формование воды",
          "Move, shape, colour or freeze a small amount of water.",
          "Сдвиньте, слепите, окрасьте или заморозьте немного воды."),
    spell("gust", "Gust", 0, "transmutation", A, "30 feet", "V, S", INST,
          ["DRUID", "SORCERER", "WIZARD"],
          "Шквал",
          "A blast of air pushes a creature or a small object away from you.",
          "Порыв воздуха отталкивает от вас существо или небольшой предмет."),
    # 1st level: warlock and sorcerer.
    spell("cause-fear", "Cause Fear", 1, "necromancy", A, "60 feet", "V", C1, ["WARLOCK", "WIZARD"],
          "Вызов страха",
          "Awaken a creature's dread of death so that it is frightened of you.",
          "Пробудите в существе ужас перед смертью, и оно испугается вас."),
    spell("armor-of-agathys", "Armor of Agathys", 1, "abjuration", A, "Self", "V, S, M", "1 hour", ["WARLOCK"],
          "Доспех Агатиса",
          "A coat of magical frost gives you temporary hit points and chills whoever strikes you.",
          "Покров волшебного инея даёт вам временные хиты и морозит каждого, кто вас бьёт."),
    spell("arms-of-hadar", "Arms of Hadar", 1, "conjuration", A, "Self (10-foot radius)", "V, S", INST, ["WARLOCK"],
          "Руки Хадара",
          "Dark tendrils lash every creature around you and keep them from reacting.",
          "Тёмные щупальца хлещут всех вокруг вас и не дают им ответить."),
    spell("distort-value", "Distort Value", 1, "illusion", "1 minute", "Touch", "V", "8 hours",
          ["BARD", "SORCERER", "WARLOCK", "WIZARD"],
          "Искажение цены",
          "Make an object look twice as valuable or half as valuable as it really is.",
          "Сделайте так, чтобы вещь выглядела вдвое дороже или вдвое дешевле, чем есть."),
    spell("absorb-elements", "Absorb Elements", 1, "abjuration", R, "Self", "S", "1 round",
          ["DRUID", "RANGER", "SORCERER", "WIZARD"],
          "Поглощение стихий",
          "When elemental damage hits you, take less of it and add it to your next melee strike.",
          "Когда вас ранит стихия, примите меньше урона и вложите его в следующий удар."),
    spell("catapult", "Catapult", 1, "transmutation", A, "60 feet", "S", INST, ["SORCERER", "WIZARD"],
          "Катапульта",
          "Hurl a small object in a straight line so that it strikes whatever it meets.",
          "Метните небольшой предмет по прямой, и он бьёт во всё, что встретит."),
    spell("chaos-bolt", "Chaos Bolt", 1, "evocation", A, "120 feet", "V, S", INST, ["SORCERER"],
          "Снаряд хаоса",
          "A bolt of shifting energy of a random kind strikes a creature and may leap to another.",
          "Снаряд переменчивой энергии случайного вида бьёт в существо и может перескочить на другое."),
    spell("earth-tremor", "Earth Tremor", 1, "evocation", A, "Self (10-foot radius)", "V, S", INST,
          ["BARD", "DRUID", "SORCERER", "WIZARD"],
          "Дрожь земли",
          "Shake the ground around you, knocking creatures down and loosening the earth.",
          "Встряхните землю вокруг себя, сбивая существ с ног и разрыхляя почву."),
    spell("ice-knife", "Ice Knife", 1, "conjuration", A, "60 feet", "S, M", INST,
          ["DRUID", "SORCERER", "WIZARD"],
          "Ледяной кинжал",
          "Throw a shard of ice that bursts into freezing splinters around its target.",
          "Метните осколок льда, который взрывается ледяной крошкой вокруг цели."),
    spell("silvery-barbs", "Silvery Barbs", 1, "enchantment", R, "60 feet", "V", INST,
          ["BARD", "SORCERER", "WIZARD"],
          "Искусная острота",
          "Make a creature that just succeeded reroll and give an ally an edge on their next roll.",
          "Заставьте преуспевшее существо перебросить кость и дайте союзнику преимущество."),
    # SRD spells the catalogue did not have.
    spell("blink", "Blink", 3, "transmutation", A, "Self", "V, S", "1 minute", ["SORCERER", "WIZARD"],
          "Мерцание",
          "At the end of each of your turns you may vanish into the Ethereal Plane and return later.",
          "В конце каждого хода вы можете ускользнуть на Эфирный план и вернуться позже."),
    spell("slow", "Slow", 3, "transmutation", A, "120 feet", "V, S, M", C1, ["SORCERER", "WIZARD"],
          "Замедление",
          "Up to six creatures move and act as if time dragged around them.",
          "До шести существ двигаются и действуют так, будто время вокруг них тянется."),
    spell("greater-invisibility", "Greater Invisibility", 4, "illusion", A, "Touch", "V, S", C1,
          ["BARD", "SORCERER", "WIZARD"],
          "Высшая невидимость",
          "A creature becomes invisible and stays so even while it attacks or casts spells.",
          "Существо становится невидимым и остаётся таким, даже когда атакует или колдует."),
    spell("mordenkainens-private-sanctum", "Mordenkainen's Private Sanctum", 4, "abjuration", "10 minutes",
          "120 feet", "V, S, M", "24 hours", ["WIZARD"],
          "Кабинет Морденкайнена",
          "Seal an area against scrying, teleportation and eavesdropping.",
          "Закройте место от подглядывания, телепортации и подслушивания."),
    spell("leomunds-secret-chest", "Leomund's Secret Chest", 4, "conjuration", A, "Touch", "V, S, M", INST,
          ["WIZARD"],
          "Леомундов потайной сундук",
          "Hide a chest on the Ethereal Plane and call it back when you need it.",
          "Спрячьте сундук на Эфирном плане и призывайте его, когда он нужен."),
    spell("nystuls-magic-aura", "Nystul's Magic Aura", 2, "illusion", A, "Touch", "V, S, M", "24 hours",
          ["WIZARD"],
          "Нистулова ложная аура",
          "Give a creature or object a false magical aura that misleads detection spells.",
          "Наделите существо или вещь ложной магической аурой, которая обманывает обнаружение."),
    spell("bigbys-hand", "Bigby's Hand", 5, "evocation", A, "120 feet", "V, S, M", C1,
          ["SORCERER", "WIZARD"],
          "Длань Бигби",
          "A huge hand of force appears and punches, shoves, grabs or shields at your command.",
          "Огромная рука из силы бьёт, толкает, хватает или прикрывает по вашему слову."),
    spell("magic-jar", "Magic Jar", 6, "necromancy", "1 minute", "Self", "V, S, M", "Until dispelled", ["WIZARD"],
          "Волшебный сосуд",
          "Move your soul into a container and from there try to take over nearby bodies.",
          "Переместите душу в сосуд и оттуда пытайтесь завладеть телами поблизости."),
    spell("wall-of-thorns", "Wall of Thorns", 6, "conjuration", A, "120 feet", "V, S, M", C10, ["DRUID"],
          "Терновая стена",
          "Raise a wall of tangled, needle-sharp brush that tears at anyone passing through.",
          "Поднимите стену спутанных колючих зарослей, которая рвёт каждого, кто сквозь неё идёт."),
    spell("astral-projection", "Astral Projection", 9, "necromancy", "1 hour", "10 feet", "V, S, M", "Special",
          ["CLERIC", "WARLOCK", "WIZARD"],
          "Проекция в астрал",
          "You and your companions travel the Astral Plane while your bodies sleep behind.",
          "Вы и спутники странствуете по Астральному плану, пока ваши тела спят."),
    spell("foresight", "Foresight", 9, "divination", "1 minute", "Touch", "V, S, M", "8 hours",
          ["BARD", "DRUID", "WARLOCK", "WIZARD"],
          "Предвидение",
          "A creature sees moments ahead: it cannot be surprised and has the edge on its rolls.",
          "Существо видит чуть вперёд: его не застать врасплох, и броски ему удаются лучше."),
    spell("gate", "Gate", 9, "conjuration", A, "60 feet", "V, S, M", C1,
          ["CLERIC", "SORCERER", "WARLOCK", "WIZARD"],
          "Врата",
          "Open a portal to another plane, or call a named creature through it.",
          "Откройте проход на другой план или призовите сквозь него существо по имени."),
    spell("imprisonment", "Imprisonment", 9, "abjuration", "1 minute", "30 feet", "V, S, M", "Until dispelled",
          ["WARLOCK", "WIZARD"],
          "Заточение",
          "Bind a creature in a magical prison of your choice until a set condition frees it.",
          "Заточите существо в выбранную волшебную темницу, пока его не освободит условие."),
    spell("mass-heal", "Mass Heal", 9, "evocation", A, "60 feet", "V, S", INST, ["CLERIC"],
          "Множественное полное исцеление",
          "A flood of healing restores a great deal of health spread among many creatures.",
          "Поток целительной силы возвращает много здоровья, разделённого между многими."),
    spell("meteor-swarm", "Meteor Swarm", 9, "evocation", A, "1 mile", "V, S", INST, ["SORCERER", "WIZARD"],
          "Метеоритный дождь",
          "Four blazing orbs fall from the sky and explode in fire and force.",
          "Четыре пылающих шара падают с неба и взрываются огнём и силой."),
    spell("power-word-kill", "Power Word Kill", 9, "enchantment", A, "60 feet", "V", INST,
          ["BARD", "SORCERER", "WARLOCK", "WIZARD"],
          "Слово силы: смерть",
          "Speak a word that slays a creature outright if it is weak enough.",
          "Произнесите слово, которое убивает существо на месте, если оно достаточно ослаблено."),
    spell("prismatic-wall", "Prismatic Wall", 9, "abjuration", A, "60 feet", "V, S", "10 minutes", ["WIZARD"],
          "Радужная стена",
          "Raise a shimmering wall of seven coloured layers, each with its own danger.",
          "Поднимите мерцающую стену из семи цветных слоёв, каждый со своей опасностью."),
    spell("shapechange", "Shapechange", 9, "transmutation", A, "Self", "V, S, M", C1H, ["DRUID", "WIZARD"],
          "Полное превращение",
          "Take the form of a creature you have seen and switch forms while the spell lasts.",
          "Примите облик виденного существа и меняйте облики, пока длится заклинание."),
    spell("storm-of-vengeance", "Storm of Vengeance", 9, "conjuration", A, "Sight", "V, S", C1, ["DRUID"],
          "Гроза гнева",
          "A vast storm cloud brings thunder, acid rain, lightning and hail over a wide area.",
          "Огромная грозовая туча обрушивает гром, кислотный дождь, молнии и град на широкую округу."),
    spell("time-stop", "Time Stop", 9, "transmutation", A, "Self", "V", INST, ["SORCERER", "WIZARD"],
          "Остановка времени",
          "Time stops for everyone but you for a few turns.",
          "Время замирает для всех, кроме вас, на несколько ходов."),
    spell("true-polymorph", "True Polymorph", 9, "transmutation", A, "30 feet", "V, S, M", C1H,
          ["BARD", "WARLOCK", "WIZARD"],
          "Истинное превращение",
          "Turn a creature into another creature or an object, or an object into a creature.",
          "Превратите существо в другое существо или в предмет, а предмет в существо."),
    spell("true-resurrection", "True Resurrection", 9, "necromancy", "1 hour", "Touch", "V, S, M", INST,
          ["CLERIC", "DRUID"],
          "Истинное воскрешение",
          "Bring back a creature long dead, even with no body left, whole and healthy.",
          "Верните к жизни давно умершее существо, даже без тела, целым и здоровым."),
    spell("weird", "Weird", 9, "illusion", A, "120 feet", "V, S", C1, ["WARLOCK", "WIZARD"],
          "Смертный ужас",
          "Plunge several creatures into their deepest fears, which wound them each turn.",
          "Погрузите несколько существ в их глубочайшие страхи, которые ранят их каждый ход."),
    spell("wish", "Wish", 9, "conjuration", A, "Self", "V", INST, ["SORCERER", "WIZARD"],
          "Исполнение желаний",
          "Copy any spell up to 8th level, or ask for something greater at a risk.",
          "Повторите любое заклинание до 8 круга или попросите о большем, но с риском."),
]


def norm(name):
    return re.sub(r"[^a-z]", "", name.lower())


def classes_ru(classes):
    return ", ".join(CLASS_RU[c] for c in classes) or "—"


def main():
    write = "--write" in sys.argv
    spells = json.loads(SPELLS.read_text(encoding="utf-8"))
    srd = json.loads(SRD.read_text(encoding="utf-8"))
    by_id = {s["id"]: s for s in spells}

    added = []
    for new in NEW_SPELLS:
        if new["id"] not in by_id:
            spells.append(new)
            by_id[new["id"]] = new
            added.append(new)
    by_name = {norm(s["name"]): s for s in spells}

    # SRD classes per spell id, and SRD spells missing from the catalogue.
    srd_classes = {}
    srd_levels = {}
    not_found = []
    for cls, levels in srd.items():
        if cls.startswith("_"):
            continue
        for level, names in levels.items():
            for name in names:
                s = by_id.get(ALIASES.get(name, "")) or by_name.get(norm(name))
                if not s:
                    not_found.append(f"{name} ({CLASS_RU[cls]}, {level})")
                    continue
                srd_classes.setdefault(s["id"], set()).add(cls)
                srd_levels[s["id"]] = int(level)
    for cls, ids in EXPANDED.items():
        for sid in ids:
            srd_classes[sid].add(cls)

    changes = []  # (nameRu, id, field, before, after)
    added_ids = {s["id"] for s in added}
    for s in spells:
        sid = s["id"]
        target = None
        if sid in srd_classes:
            target = [c for c in CLASSES if c in srd_classes[sid]]
        elif sid in NON_SRD_CLASSES:
            target = NON_SRD_CLASSES[sid]
        if target is not None and s["classes"] != target and sid not in added_ids:
            changes.append((s["nameRu"], sid, "классы", classes_ru(s["classes"]), classes_ru(target)))
        if target is not None:
            s["classes"] = target
        if sid in LEVEL_FIXES and s["level"] != LEVEL_FIXES[sid]:
            changes.append((s["nameRu"], sid, "круг", str(s["level"]), str(LEVEL_FIXES[sid])))
            s["level"] = LEVEL_FIXES[sid]
        if sid in srd_levels and srd_levels[sid] != s["level"]:
            print(f"! {sid}: level {s['level']} in catalogue, {srd_levels[sid]} in SRD")
        if sid in RENAMES and s["nameRu"] != RENAMES[sid]:
            changes.append((RENAMES[sid], sid, "название", s["nameRu"], RENAMES[sid]))
            s["nameRu"] = RENAMES[sid]

    names_ru = {}
    for s in spells:
        names_ru.setdefault(s["nameRu"], []).append(s["id"])
    clashes = {n: ids for n, ids in names_ru.items() if len(ids) > 1}

    lines = [
        "# Аудит заклинаний",
        "",
        "Создано `scripts/audit_spell_classes.py`. Классы SRD 5.1 сверены со списками",
        "`scripts/srd-spell-lists.json`; для колдуна и чародея учтены официальные",
        "дополнения к спискам. Названия колдуна и чародея приведены к справочнику ГМа.",
        "",
        "## Изменения: было → стало",
        "",
        "| Заклинание | id | Что | Было | Стало |",
        "|---|---|---|---|---|",
    ]
    for name, sid, field, before, after in sorted(changes, key=lambda c: (c[2], c[0])):
        lines.append(f"| {name} | `{sid}` | {field} | {before} | {after} |")
    lines += ["", f"## Добавлено ({len(added)})", "", "| Заклинание | id | Круг | Классы |", "|---|---|---|---|"]
    for s in sorted(added, key=lambda s: (s["level"], s["nameRu"])):
        lines.append(f"| {s['nameRu']} | `{s['id']}` | {s['level'] or 'заговор'} | {classes_ru(s['classes'])} |")
    if not_found:
        lines += ["", "## Нет в каталоге", ""] + [f"- {n}" for n in not_found]
    lines += ["", "## Колдун и чародей: заговоры и 1 круг", ""]
    for cls in ("WARLOCK", "SORCERER"):
        for level in (0, 1):
            names = sorted(s["nameRu"] for s in spells if s["level"] == level and cls in s["classes"])
            title = "заговоры" if level == 0 else "1 круг"
            lines.append(f"- **{CLASS_RU[cls].capitalize()}, {title} ({len(names)}):** {', '.join(names)}")
    non_srd = sorted((s for s in spells if s["id"] not in srd_classes), key=lambda s: (s["level"], s["nameRu"]))
    lines += ["", f"## Не из SRD ({len(non_srd)})", "",
              "Классы сверены с книгами, откуда заклинания взяты; исправленные есть в таблице выше.", "",
              "| Заклинание | id | Круг | Классы |", "|---|---|---|---|"]
    for s in non_srd:
        lines.append(f"| {s['nameRu']} | `{s['id']}` | {s['level'] or 'заговор'} | {classes_ru(s['classes'])} |")
    if clashes:
        lines += ["", "## Одинаковые русские названия", ""]
        lines += [f"- {n}: {', '.join(ids)}" for n, ids in sorted(clashes.items())]
    report = "\n".join(lines) + "\n"

    print(report)
    if write:
        SPELLS.write_text(json.dumps(spells, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        REPORT.write_text(report, encoding="utf-8")
        print(f"Wrote {SPELLS.relative_to(ROOT)} ({len(spells)} spells) and {REPORT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
