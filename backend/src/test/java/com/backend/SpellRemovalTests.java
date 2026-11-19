package com.backend;

import com.backend.dto.CharacterCreateRequest;
import com.backend.dto.KnownSpellResponse;
import com.backend.entity.Character;
import com.backend.entity.KnownSpell;
import com.backend.entity.User;
import com.backend.exception.ApiException;
import com.backend.repository.CharacterRepository;
import com.backend.repository.GmActionLogRepository;
import com.backend.repository.KnownSpellRepository;
import com.backend.service.CharacterCreationService;
import com.backend.service.CharacterRules;
import com.backend.service.RoleService;
import com.backend.service.SpellResearchService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

// Stage 13: taking spells off the sheet. The owner removes cantrips (and
// so frees a place for another), the GM removes anything, logged.
@SpringBootTest
class SpellRemovalTests {

    @Autowired private RoleService roleService;
    @Autowired private CharacterCreationService creationService;
    @Autowired private SpellResearchService research;
    @Autowired private CharacterRepository characterRepository;
    @Autowired private KnownSpellRepository knownSpellRepository;
    @Autowired private GmActionLogRepository logRepository;

    private User newPlayer() {
        String tag = UUID.randomUUID().toString().substring(0, 8);
        return roleService.createAccount("spl-" + tag, tag + "@example.test", "test-password-123");
    }

    private User newGm() {
        return roleService.assignRole(newPlayer().getId(), RoleService.OWNER_KEY);
    }

    // A level-1 warlock: two cantrips, the most the class knows at level 1.
    private Character warlock(User owner) {
        CharacterCreateRequest r = new CharacterCreateRequest();
        r.setName("Ирма");
        r.setRaceKey("Human");
        r.setClassKey("Warlock");
        r.setBackgroundKey("CLERK");
        r.setAbilityMethod("STANDARD");
        r.setBaseScores(Map.of("STR", 8, "DEX", 14, "CON", 13, "INT", 10, "WIS", 12, "CHA", 15));
        r.setClassSkills(List.of("ARCANA", "DECEPTION"));
        r.setCantrips(List.of("eldritch-blast", "chill-touch"));
        r.setRuneTier("COMMON");
        r.setStartLevel(1);
        return creationService.create(r, owner.getId());
    }

    private List<String> known(Character c) {
        return research.knownSpells(c.getId()).stream().map(KnownSpellResponse::getSpellId).toList();
    }

    @Test
    void cantripsKnownFollowTheClassTables() {
        assertEquals(2, CharacterRules.cantripsKnown("Warlock", 2, 1));
        assertEquals(3, CharacterRules.cantripsKnown("Warlock", 2, 4));
        assertEquals(4, CharacterRules.cantripsKnown("Warlock", 2, 10));
        assertEquals(6, CharacterRules.cantripsKnown("Sorcerer", 4, 20));
        assertEquals(2, CharacterRules.cantripsKnown("Artificer", 2, 9));
        assertEquals(4, CharacterRules.cantripsKnown("Artificer", 2, 14));
    }

    @Test
    void ownerRemovesACantripAndMayTakeAnother() {
        User player = newPlayer();
        Character c = warlock(player);

        ApiException full = assertThrows(ApiException.class, () -> research.addCantrip(c.getId(), "mage-hand", player));
        assertEquals("Заговоров уже 2 из 2. Уберите один, чтобы взять другой.", full.getMessage());

        research.removeSpell(c.getId(), "chill-touch", player);
        assertFalse(known(c).contains("chill-touch"));

        research.addCantrip(c.getId(), "mage-hand", player);
        assertTrue(known(c).containsAll(List.of("eldritch-blast", "mage-hand")));
    }

    @Test
    void ownerCannotRemoveSpellsOfALevelNorSomeoneElse() {
        User player = newPlayer();
        Character c = warlock(player);
        knownSpellRepository.save(KnownSpell.builder().character(characterRepository.findById(c.getId()).orElseThrow()).spellId("hex").build());

        ApiException levelled = assertThrows(ApiException.class, () -> research.removeSpell(c.getId(), "hex", player));
        assertEquals(403, levelled.getStatus().value());
        assertTrue(known(c).contains("hex"));

        User stranger = newPlayer();
        ApiException foreign = assertThrows(ApiException.class, () -> research.removeSpell(c.getId(), "eldritch-blast", stranger));
        assertEquals(403, foreign.getStatus().value());

        ApiException missing = assertThrows(ApiException.class, () -> research.removeSpell(c.getId(), "fireball", player));
        assertEquals(404, missing.getStatus().value());
    }

    @Test
    void gmRemovesAnySpellAndItIsLogged() {
        User player = newPlayer();
        User gm = newGm();
        Character c = warlock(player);
        knownSpellRepository.save(KnownSpell.builder().character(characterRepository.findById(c.getId()).orElseThrow()).spellId("hex").build());

        research.removeSpell(c.getId(), "hex", gm);
        research.removeSpell(c.getId(), "eldritch-blast", gm);

        assertEquals(List.of("chill-touch"), known(c));
        assertEquals(2, logRepository.findAll().stream()
                .filter(l -> "SPELL_REMOVED".equals(l.getAction()) && c.getId().equals(l.getTargetId())).count());
        // The GM is not held to the limit.
        research.addCantrip(c.getId(), "mage-hand", gm);
        research.addCantrip(c.getId(), "minor-illusion", gm);
        assertEquals(3, known(c).size());
    }
}
