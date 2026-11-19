package com.backend.service;

import com.backend.entity.Campaign;
import com.backend.entity.Character;
import com.backend.entity.User;
import com.backend.exception.ApiException;
import com.backend.repository.CampaignRepository;
import com.backend.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class CampaignService {

    private final CampaignRepository campaignRepository;
    private final UserRepository userRepository;
    private final GmLogService gmLog;

    /** Opens a campaign; rules missing from the body take the defaults. Only the GM. */
    @Transactional
    public Campaign createCampaign(Map<String, Object> body, Long userId) {
        User owner = gm(userId);
        Campaign campaign = Campaign.builder().owner(owner).build();
        apply(campaign, body);
        return campaignRepository.save(campaign);
    }

    /**
     * Changes the name, description and character creation rules. Characters
     * already created keep their scores. Only the GM.
     */
    @Transactional
    public Campaign updateCampaign(Long id, Map<String, Object> body, Long userId) {
        User actor = gm(userId);
        Campaign campaign = getCampaign(id);
        String before = rulesText(campaign);
        apply(campaign, body);
        String after = rulesText(campaign);
        if (!before.equals(after)) {
            gmLog.record(actor, "CAMPAIGN_RULES", "CAMPAIGN", campaign.getId(), campaign.getName(), before + " → " + after);
        }
        return campaignRepository.save(campaign);
    }

    public List<Campaign> getAllCampaigns() {
        return campaignRepository.findAllByOrderByCreatedAtDesc();
    }

    public Campaign getCampaign(Long id) {
        return campaignRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("Кампания не найдена."));
    }

    public List<Character> getCampaignCharacters(Long campaignId) {
        Campaign campaign = getCampaign(campaignId);
        return campaign.getCharacters();
    }

    /** «база 8, 20 очков, максимум 15» - the same words as the wizard. */
    public static String rulesText(Campaign c) {
        CharacterRules.AbilityRules r = CharacterRules.AbilityRules.of(c);
        return "база " + r.base() + ", " + r.pool() + " " + pointsWord(r.pool()) + ", максимум " + (r.maxFinal() == null ? "без ограничения" : r.maxFinal())
                + ", способы " + String.join("/", c.getAbilityMethods()) + (r.racialBonuses() ? "" : ", без бонусов расы");
    }

    static String pointsWord(int n) {
        int d = n % 10;
        int h = n % 100;
        if (d == 1 && h != 11) return "очко";
        if (d >= 2 && d <= 4 && (h < 12 || h > 14)) return "очка";
        return "очков";
    }

    private User gm(Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> ApiException.notFound("Пропуск не найден."));
        if (!user.isGm()) throw ApiException.forbidden("Кампании ведёт ГМ.");
        return user;
    }

    // Only keys present in the body change; abilityMaxFinal: null = no limit.
    private static void apply(Campaign c, Map<String, Object> body) {
        if (body.containsKey("name")) {
            String name = body.get("name") == null ? "" : body.get("name").toString().strip();
            if (name.isEmpty()) throw ApiException.badRequest("Укажите название кампании.");
            c.setName(name);
        }
        if (c.getName() == null) throw ApiException.badRequest("Укажите название кампании.");
        if (body.containsKey("description")) {
            Object d = body.get("description");
            c.setDescription(d == null || d.toString().isBlank() ? null : d.toString().strip());
        }
        if (body.containsKey("abilityBase")) c.setAbilityBase(number(body, "abilityBase", 3, 15));
        if (body.containsKey("abilityPointPool")) c.setAbilityPointPool(number(body, "abilityPointPool", 0, 60));
        if (body.containsKey("abilityMaxBought")) c.setAbilityMaxBought(number(body, "abilityMaxBought", 3, 20));
        if (body.containsKey("abilityMaxFinal")) {
            c.setAbilityMaxFinal(body.get("abilityMaxFinal") == null ? null : number(body, "abilityMaxFinal", 3, 30));
        }
        if (body.containsKey("abilityMethods")) {
            Set<String> methods = new LinkedHashSet<>();
            if (body.get("abilityMethods") instanceof List<?> list) list.forEach(m -> methods.add(String.valueOf(m)));
            if (methods.isEmpty() || !CharacterRules.METHODS.containsAll(methods)) {
                throw ApiException.badRequest("Отметьте хотя бы один способ: покупка очков, стандартный набор или броски.");
            }
            c.setAbilityMethods(new ArrayList<>(CharacterRules.METHODS.stream().filter(methods::contains).toList()));
        }
        if (body.containsKey("racialBonuses")) c.setRacialBonuses(Boolean.TRUE.equals(body.get("racialBonuses")));

        if (c.getAbilityMaxBought() < c.getAbilityBase()) {
            throw ApiException.badRequest("Максимум покупки не может быть ниже базы.");
        }
        if (c.getAbilityMaxFinal() != null && c.getAbilityMaxFinal() < c.getAbilityBase()) {
            throw ApiException.badRequest("Максимум с бонусами не может быть ниже базы.");
        }
    }

    private static int number(Map<String, Object> body, String key, int min, int max) {
        Object v = body.get(key);
        int n;
        try {
            n = v instanceof Number num ? num.intValue() : Integer.parseInt(String.valueOf(v).strip());
        } catch (NumberFormatException e) {
            throw ApiException.badRequest("Правила кампании: нужно число от " + min + " до " + max + ".");
        }
        if (n < min || n > max) throw ApiException.badRequest("Правила кампании: нужно число от " + min + " до " + max + ".");
        return n;
    }
}
