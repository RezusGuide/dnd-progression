package com.backend;

import com.backend.dto.CharacterCreateRequest;
import com.backend.entity.Campaign;
import com.backend.entity.Character;
import com.backend.entity.User;
import com.backend.exception.ApiException;
import com.backend.repository.CampaignRepository;
import com.backend.repository.GmActionLogRepository;
import com.backend.service.CampaignService;
import com.backend.service.CharacterCreationService;
import com.backend.service.CharacterRules;
import com.backend.service.RoleService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

// Stage 13: character creation rules come from the campaign.
@SpringBootTest
class CampaignRulesTests {

    @Autowired private RoleService roleService;
    @Autowired private CharacterCreationService creationService;
    @Autowired private CampaignService campaignService;
    @Autowired private CampaignRepository campaignRepository;
    @Autowired private GmActionLogRepository logRepository;

    private User newPlayer() {
        String tag = UUID.randomUUID().toString().substring(0, 8);
        return roleService.createAccount("rules-" + tag, tag + "@example.test", "test-password-123");
    }

    private User newGm() {
        return roleService.assignRole(newPlayer().getId(), RoleService.OWNER_KEY);
    }

    /** A campaign with the defaults: base 8, 20 points, up to 15, only point buy. */
    private Campaign defaults(User gm) {
        return campaignService.createCampaign(Map.of("name", "Златопрядье"), gm.getId());
    }

    private static CharacterCreateRequest human(Campaign campaign, String method, Map<String, Integer> scores) {
        CharacterCreateRequest r = new CharacterCreateRequest();
        r.setCampaignId(campaign == null ? null : campaign.getId());
        r.setName("Тест");
        r.setRaceKey("Human");
        r.setClassKey("Fighter");
        r.setBackgroundKey("CLERK");
        r.setAbilityMethod(method);
        r.setBaseScores(scores);
        r.setRuneTier("COMMON");
        r.setStartLevel(1);
        return r;
    }

    private static Map<String, Integer> scores(int str, int dex, int con, int intl, int wis, int cha) {
        return Map.of("STR", str, "DEX", dex, "CON", con, "INT", intl, "WIS", wis, "CHA", cha);
    }

    @Test
    void pointCostFollowsTheSrdTableFromTheBase() {
        assertEquals(0, CharacterRules.pointBuyCost(8, 8, 15));
        assertEquals(5, CharacterRules.pointBuyCost(13, 8, 15));
        assertEquals(9, CharacterRules.pointBuyCost(15, 8, 15));
        // From base 10: 11-13 cost 1 each, 14 and 15 cost 2 each.
        assertEquals(0, CharacterRules.pointBuyCost(10, 10, 15));
        assertEquals(7, CharacterRules.pointBuyCost(15, 10, 15));
        // Above 15: +2 per step.
        assertEquals(11, CharacterRules.pointBuyCost(16, 8, 17));
        assertEquals(13, CharacterRules.pointBuyCost(17, 8, 17));
        // Outside base..maxBought.
        assertEquals(-1, CharacterRules.pointBuyCost(9, 10, 15));
        assertEquals(-1, CharacterRules.pointBuyCost(16, 8, 15));
        // The old table is the same as base 8, up to 15.
        for (int s = 8; s <= 15; s++) assertEquals(CharacterRules.pointBuyCost(s), CharacterRules.pointBuyCost(s, 8, 15));
    }

    @Test
    void newCampaignGetsTheDefaultRules() {
        Campaign c = defaults(newGm());
        assertEquals(8, c.getAbilityBase());
        assertEquals(20, c.getAbilityPointPool());
        assertEquals(15, c.getAbilityMaxBought());
        assertEquals(15, c.getAbilityMaxFinal());
        assertEquals(List.of("POINT_BUY"), c.getAbilityMethods());
        assertTrue(c.getRacialBonuses());
    }

    @Test
    void buyingMoreThanThePoolIsRejected() {
        User player = newPlayer();
        Campaign c = defaults(newGm());
        // 15 + 14 + 13 = 9 + 7 + 5 = 21 points.
        ApiException e = assertThrows(ApiException.class,
                () -> creationService.create(human(c, "POINT_BUY", scores(15, 14, 13, 8, 8, 8)), player.getId()));
        assertEquals("Покупка очков: потрачено 21 из 20.", e.getMessage());

        // 15 + 14 + 12 = 20 points fit.
        Character ok = creationService.create(human(c, "POINT_BUY", scores(15, 14, 12, 8, 8, 8)), player.getId());
        assertEquals(c.getId(), ok.getCampaign().getId());
    }

    @Test
    void racialBonusAboveTheMaximumBurnsOff() {
        User player = newPlayer();
        Campaign c = defaults(newGm());
        Character ch = creationService.create(human(c, "POINT_BUY", scores(15, 14, 12, 8, 8, 8)), player.getId());
        assertEquals(15, ch.getStrength());  // 15 + 1 (human), cut to 15
        assertEquals(15, ch.getDexterity()); // 14 + 1
        assertEquals(13, ch.getConstitution());
    }

    @Test
    void scoreAboveTheMaximumIsRejected() {
        User player = newPlayer();
        User gm = newGm();
        Campaign c = defaults(gm);
        Map<String, Object> rules = new HashMap<>();
        rules.put("abilityMethods", List.of("POINT_BUY", "ROLL"));
        campaignService.updateCampaign(c.getId(), rules, gm.getId());

        ApiException e = assertThrows(ApiException.class,
                () -> creationService.create(human(c, "ROLL", scores(17, 12, 12, 10, 10, 10)), player.getId()));
        assertEquals("Характеристика выше максимума кампании: 15.", e.getMessage());
    }

    @Test
    void methodsTheCampaignDoesNotAllowAreRejected() {
        User player = newPlayer();
        Campaign c = defaults(newGm());
        ApiException e = assertThrows(ApiException.class,
                () -> creationService.create(human(c, "STANDARD", scores(15, 14, 13, 12, 10, 8)), player.getId()));
        assertEquals("Этот способ распределения характеристик кампания не разрешает.", e.getMessage());
        assertThrows(ApiException.class,
                () -> creationService.create(human(c, "ROLL", scores(12, 12, 12, 12, 12, 12)), player.getId()));
    }

    @Test
    void playersNeedACampaignTheGmDoesNot() {
        ApiException e = assertThrows(ApiException.class,
                () -> creationService.create(human(null, "STANDARD", scores(15, 14, 13, 12, 10, 8)), newPlayer().getId()));
        assertEquals("Выберите кампанию.", e.getMessage());

        // The GM outside any campaign: book rules, no limit after bonuses.
        Character npc = creationService.create(human(null, "STANDARD", scores(15, 14, 13, 12, 10, 8)), newGm().getId());
        assertEquals(16, npc.getStrength());
        assertNull(npc.getCampaign());
    }

    @Test
    void baseAndPoolComeFromTheCampaign() {
        User gm = newGm();
        Campaign c = defaults(gm);
        Map<String, Object> rules = new HashMap<>();
        rules.put("abilityBase", 10);
        rules.put("abilityPointPool", 7);
        rules.put("abilityMaxFinal", null);
        rules.put("racialBonuses", false);
        campaignService.updateCampaign(c.getId(), rules, gm.getId());

        User player = newPlayer();
        // From 10: 15 costs 7.
        Character ch = creationService.create(human(c, "POINT_BUY", scores(15, 10, 10, 10, 10, 10)), player.getId());
        assertEquals(15, ch.getStrength()); // no racial bonus in this campaign
        assertEquals(10, ch.getCharisma());

        ApiException e = assertThrows(ApiException.class,
                () -> creationService.create(human(c, "POINT_BUY", scores(15, 8, 10, 10, 10, 10)), player.getId()));
        assertEquals("Покупка очков: значения от 10 до 15.", e.getMessage());
    }

    @Test
    void onlyTheGmKeepsCampaignsAndRuleChangesAreLogged() {
        User player = newPlayer();
        ApiException e = assertThrows(ApiException.class,
                () -> campaignService.createCampaign(Map.of("name", "Своя"), player.getId()));
        assertEquals(403, e.getStatus().value());

        User gm = newGm();
        Campaign c = defaults(gm);
        assertThrows(ApiException.class, () -> campaignService.updateCampaign(c.getId(), Map.of("abilityPointPool", 27), player.getId()));

        long before = logRepository.count();
        campaignService.updateCampaign(c.getId(), Map.of("abilityPointPool", 27), gm.getId());
        assertEquals(27, campaignRepository.findById(c.getId()).orElseThrow().getAbilityPointPool());
        assertEquals(before + 1, logRepository.count());

        assertThrows(ApiException.class, () -> campaignService.updateCampaign(c.getId(), Map.of("abilityMethods", List.of()), gm.getId()));
        assertThrows(ApiException.class, () -> campaignService.updateCampaign(c.getId(), Map.of("abilityMaxBought", 6), gm.getId()));
    }
}
