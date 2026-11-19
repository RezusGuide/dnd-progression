package com.backend;

import com.backend.model.Spell;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import java.io.InputStream;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * The spell catalogue (spells.json) after the class audit
 * (scripts/audit_spell_classes.py).
 */
class SpellCatalogTests {

    private static final List<String> CLASSES =
            List.of("BARD", "CLERIC", "DRUID", "PALADIN", "RANGER", "SORCERER", "WARLOCK", "WIZARD");
    // Paladins and rangers have no cantrips.
    private static final List<String> CANTRIP_CLASSES =
            List.of("BARD", "CLERIC", "DRUID", "SORCERER", "WARLOCK", "WIZARD");
    private static final Set<String> SCHOOLS = Set.of("abjuration", "conjuration", "divination",
            "enchantment", "evocation", "illusion", "necromancy", "transmutation");

    private static List<Spell> spells;
    private static Map<String, Spell> byId;

    @BeforeAll
    static void load() throws Exception {
        try (InputStream in = SpellCatalogTests.class.getResourceAsStream("/spells.json")) {
            spells = new ObjectMapper().readValue(in, new TypeReference<>() {});
        }
        byId = spells.stream().collect(Collectors.toMap(Spell::getId, Function.identity()));
    }

    private static Set<String> ids(String cls, int level) {
        return spells.stream()
                .filter(s -> s.getLevel() == level && s.getClasses().contains(cls))
                .map(Spell::getId)
                .collect(Collectors.toSet());
    }

    @Test
    void warlockCantripsIncludeEldritchBlastAndChillTouch() {
        assertThat(ids("WARLOCK", 0)).contains("eldritch-blast", "chill-touch");
        Spell blast = byId.get("eldritch-blast");
        assertThat(blast.getNameRu()).isEqualTo("Мистический заряд");
        assertThat(blast.getSchool()).isEqualTo("evocation");
        assertThat(blast.getClasses()).containsExactly("WARLOCK");
    }

    @Test
    void everyClassHasCantripsAndFirstLevelSpells() {
        for (String cls : CANTRIP_CLASSES) {
            assertThat(ids(cls, 0)).as("cantrips of %s", cls).isNotEmpty();
        }
        for (String cls : CLASSES) {
            assertThat(ids(cls, 1)).as("1st-level spells of %s", cls).isNotEmpty();
        }
        assertThat(ids("PALADIN", 0)).isEmpty();
        assertThat(ids("RANGER", 0)).isEmpty();
    }

    @Test
    void warlockListMatchesTheGmReference() {
        Set<String> cantrips = spells.stream()
                .filter(s -> s.getLevel() == 0 && s.getClasses().contains("WARLOCK"))
                .map(Spell::getNameRu).collect(Collectors.toSet());
        assertThat(cantrips).containsExactlyInAnyOrder(
                "Волшебная рука", "Волшебный камень", "Вспышка мечей", "Громовой клинок", "Дружба",
                "Защита от оружия", "Клинок зелёного пламени", "Лассо молнии", "Леденящее прикосновение",
                "Малая иллюзия", "Меткий удар", "Мистический заряд", "Нашествие", "Обморожение",
                "Погребальный звон", "Раскат грома", "Расщепление разума", "Сотворение костра", "Фокусы",
                "Ядовитые брызги");
        Set<String> first = spells.stream()
                .filter(s -> s.getLevel() == 1 && s.getClasses().contains("WARLOCK"))
                .map(Spell::getNameRu).collect(Collectors.toSet());
        assertThat(first).containsExactlyInAnyOrder(
                "Адское возмездие", "Ведьмин снаряд", "Вызов страха", "Доспех Агатиса",
                "Защита от зла и добра", "Искажение цены", "Невидимое письмо", "Невидимый слуга",
                "Очарование личности", "Понимание языков", "Поспешное отступление", "Руки Хадара", "Сглаз");
    }

    @Test
    void sorcererHasItsSrdCoreAndNoWarlockOnlySpells() {
        assertThat(ids("SORCERER", 0)).contains("fire-bolt", "chill-touch", "ray-of-frost", "shocking-grasp",
                "mage-hand", "prestidigitation", "minor-illusion");
        assertThat(ids("SORCERER", 1)).contains("magic-missile", "shield", "chaos-bolt", "burning-hands")
                .doesNotContain("longstrider", "hex", "armor-of-agathys");
        assertThat(ids("SORCERER", 3)).contains("counterspell", "fireball", "blink", "slow");
        assertThat(ids("SORCERER", 9)).contains("wish", "meteor-swarm", "time-stop", "gate", "power-word-kill");
        assertThat(ids("WARLOCK", 1)).doesNotContain("detect-magic", "disguise-self", "tashas-caustic-brew");
    }

    @Test
    void entriesAreComplete() {
        Set<String> names = new HashSet<>();
        for (Spell s : spells) {
            assertThat(s.getLevel()).as(s.getId()).isBetween(0, 9);
            assertThat(SCHOOLS).as(s.getId()).contains(s.getSchool());
            assertThat(CLASSES).as(s.getId()).containsAll(s.getClasses());
            assertThat(s.getClasses()).as(s.getId()).isNotEmpty();
            assertThat(List.of(s.getNameRu(), s.getDescriptionRu(), s.getCastingTimeRu(), s.getRangeRu(),
                    s.getDurationRu(), s.getComponentsRu())).as(s.getId()).allSatisfy(v -> assertThat(v).isNotBlank());
            assertThat(names.add(s.getNameRu())).as("Russian name used twice: %s", s.getNameRu()).isTrue();
        }
    }
}
