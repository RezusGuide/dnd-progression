package com.backend;

import com.backend.entity.Campaign;
import com.backend.entity.User;
import com.backend.repository.CampaignRepository;

import java.util.List;

/** Campaigns for tests that create characters as players. */
final class TestCampaigns {

    private TestCampaigns() {
    }

    /** Book rules: any method, 27 points, no limit after racial bonuses. */
    static Campaign srd(CampaignRepository repo, User owner) {
        Campaign c = Campaign.builder().name("Тестовая кампания").owner(owner)
                .abilityPointPool(27).abilityMaxFinal(null).build();
        c.setAbilityMethods(List.of("POINT_BUY", "STANDARD_ARRAY", "ROLL"));
        return repo.save(c);
    }
}
