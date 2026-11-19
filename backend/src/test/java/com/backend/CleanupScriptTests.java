package com.backend;

import com.backend.dto.CharacterCreateRequest;
import com.backend.entity.*;
import com.backend.entity.Character;
import com.backend.repository.*;
import com.backend.service.CharacterCreationService;
import com.backend.service.RoleService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.io.FileSystemResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.init.ScriptUtils;

import javax.sql.DataSource;
import java.nio.file.Path;
import java.sql.Connection;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

// Stage 13: docs/zlatopryady/cleanup-test-data.sql, run on a database of its
// own filled with one row of every kind. After it only accounts (without
// testuser), roles, the world and the GM's settings remain, and no foreign
// key complains on the way.
@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:cleanupdb;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;NON_KEYWORDS=KEY,VALUE")
class CleanupScriptTests {

    private static final Path SCRIPT = Path.of("..", "docs", "zlatopryady", "cleanup-test-data.sql");

    @Autowired private DataSource dataSource;
    @Autowired private RoleService roleService;
    @Autowired private CharacterCreationService creationService;
    @Autowired private UserRepository userRepository;
    @Autowired private CampaignRepository campaignRepository;
    @Autowired private CharacterRepository characterRepository;
    @Autowired private KnownSpellRepository knownSpellRepository;
    @Autowired private ResearchNoteRepository noteRepository;
    @Autowired private ResearchDraftV2Repository draftRepository;
    @Autowired private InventoryItemRepository inventoryRepository;
    @Autowired private ChestRewardRepository rewardRepository;
    @Autowired private DreamCaseRepository dreamRepository;
    @Autowired private DreamParticipationRepository participationRepository;
    @Autowired private AnnouncementRepository announcementRepository;
    @Autowired private SessionPollRepository pollRepository;
    @Autowired private GameSessionRepository sessionRepository;
    @Autowired private GmActionLogRepository logRepository;
    @Autowired private ItemTemplateRepository templateRepository;
    @Autowired private AvailabilityProfileRepository profileRepository;
    @Autowired private AvailabilityExceptionRepository exceptionRepository;
    @Autowired private GmNoteRepository gmNoteRepository;
    @Autowired private OptionOverrideRepository overrideRepository;
    @Autowired private UnlockFlagRepository flagRepository;
    @Autowired private WorldArticleRepository worldRepository;

    private void schedule(User u) {
        profileRepository.save(AvailabilityProfile.builder().user(u).timezone("Asia/Almaty").weeklyGrid("0".repeat(336)).build());
        exceptionRepository.save(AvailabilityException.builder().user(u).date(LocalDate.now()).kind(AvailabilityException.Kind.BUSY).build());
    }

    private void seed() {
        User gm = roleService.assignRole(roleService.createAccount("gm", "gm@zlatopryady.test", "test-password-123").getId(), RoleService.OWNER_KEY);
        User player = roleService.createAccount("player", "player@mail.example", "test-password-123");
        User test = roleService.createAccount("testuser", "testuser@example.test", "test-password-123");
        schedule(player);
        schedule(test);

        Campaign campaign = campaignRepository.save(Campaign.builder().name("Тестовая кампания").owner(gm).build());
        for (User owner : List.of(player, test)) {
            CharacterCreateRequest r = new CharacterCreateRequest();
            r.setName("Тест " + owner.getUsername());
            r.setRaceKey("Human");
            r.setClassKey("Wizard");
            r.setBackgroundKey("ACOLYTE");
            r.setAbilityMethod("STANDARD");
            r.setBaseScores(Map.of("STR", 8, "DEX", 14, "CON", 13, "INT", 15, "WIS", 12, "CHA", 10));
            r.setClassSkills(List.of("ARCANA", "HISTORY"));
            r.setCantrips(List.of("fire-bolt", "ray-of-frost", "mage-hand"));
            r.setRuneTier("COMMON");
            r.setStartLevel(1);
            creationService.create(r, owner.getId()); // character, its collections, spells, admission request
        }
        // Characters belong to the campaign (the script must delete them first).
        characterRepository.findAll().forEach(ch -> { ch.setCampaign(campaign); characterRepository.save(ch); });
        Character c = characterRepository.findAll().get(0);
        c.getAspects().put("dawn", 3);
        Attack staff = new Attack();
        staff.setName("Посох");
        c.setAttacks(new java.util.ArrayList<>(List.of(staff)));
        c.setExpertiseSkills(new java.util.HashSet<>(Set.of("ARCANA")));
        characterRepository.save(c);

        noteRepository.save(ResearchNote.builder().character(c).spellId("magic-missile").grid("[]").spent("{}").build());
        draftRepository.save(ResearchDraftV2.builder().character(c).spellId("magic-missile").placed("[]").build());
        inventoryRepository.save(InventoryItem.builder().character(c).name("Шестерня").build());
        rewardRepository.save(ChestReward.builder().character(c).title("Посылка").contents("[]").build());
        DreamCase dream = dreamRepository.save(DreamCase.builder().number(1).title("Дело").campaign(campaign).build());
        participationRepository.save(DreamParticipation.builder().dream(dream).character(c).build());
        announcementRepository.save(Announcement.builder().title("Объявление").body("Текст").author(gm).build());
        SessionPoll poll = pollRepository.save(SessionPoll.builder().title("Подбор").campaign(campaign)
                .participants(new java.util.LinkedHashSet<>(List.of(player, test)))
                .dateFrom(LocalDate.now()).dateTo(LocalDate.now().plusDays(7)).gmTimezone("Asia/Almaty")
                .durationMinutes(180).minParticipants(2).build());
        sessionRepository.save(GameSession.builder().poll(poll).campaign(campaign).title("Сессия").startUtc(Instant.now()).durationMinutes(180).build());
        logRepository.save(GmActionLog.builder().at(LocalDateTime.now()).action("XP_GRANTED").build());
        templateRepository.save(ItemTemplate.builder().name("Шаблон").build());

        gmNoteRepository.save(new GmNote(GmNote.ID, "Правила мира", LocalDateTime.now()));
        overrideRepository.save(OptionOverride.builder().kind("RACE").key("Elf").status("allowed").build());
        flagRepository.save(UnlockFlag.builder().key("cleanup_test").gmLabel("подпись").build());
    }

    private long count(JdbcTemplate jdbc, String table) {
        Long n = jdbc.queryForObject("SELECT count(*) FROM " + table, Long.class);
        return n == null ? 0 : n;
    }

    @Test
    void leavesOnlyAccountsTheWorldAndSettings() throws Exception {
        seed();
        JdbcTemplate jdbc = new JdbcTemplate(dataSource);
        List<String> removed = List.of("characters", "character_proficient_saves", "character_proficient_skills",
                "character_expertise_skills", "character_attacks", "character_aspects", "known_spells", "research_notes",
                "research_drafts_v2", "admission_requests", "inventory_items", "chest_rewards", "dream_participations",
                "dream_cases", "campaigns", "announcements", "game_sessions", "session_poll_participants", "session_polls",
                "gm_action_log", "item_templates");
        for (String t : removed) assertTrue(count(jdbc, t) > 0, "seeded: " + t);
        long world = count(jdbc, "world_articles");
        long roles = count(jdbc, "roles");

        try (Connection conn = dataSource.getConnection()) {
            ScriptUtils.executeSqlScript(conn, new FileSystemResource(SCRIPT));
        }

        for (String t : removed) assertEquals(0, count(jdbc, t), "left in " + t);
        assertEquals(List.of("gm", "player"), userRepository.findAll().stream().map(User::getUsername).sorted().toList());
        assertEquals(roles, count(jdbc, "roles"));
        assertTrue(count(jdbc, "user_roles") >= 2);
        assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM user_roles WHERE user_id NOT IN (SELECT id FROM users)", Long.class));
        assertEquals(world, count(jdbc, "world_articles"));
        assertEquals(1, count(jdbc, "gm_note"));
        assertEquals(1, count(jdbc, "option_override"));
        assertTrue(count(jdbc, "unlock_flag") >= 1);
        // The player's schedule stays, testuser's went with them.
        assertEquals(1, count(jdbc, "availability_profiles"));
        assertEquals(1, count(jdbc, "availability_exceptions"));
    }
}
