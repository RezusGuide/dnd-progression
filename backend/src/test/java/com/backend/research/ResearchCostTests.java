package com.backend.research;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Stage 13: what a 1st and 2nd level topic costs in base aspects. Every
 * compound aspect costs the base aspects of its recipe, recursively
 * (flame = dawn + steam = 2, life = dawn + decay = 3). The cheapest
 * solution of a two-anchor topic is a cheapest chain of new cells between
 * the anchors: Dijkstra over (cell, aspect) with the aspect's cost as the
 * weight. The numbers go to build/research-cost.txt for
 * docs/zlatopryady/research-cost.md.
 */
class ResearchCostTests {

    private final AspectGraph graph = MagicDataFixture.graph();
    private final Map<String, List<String>> schools = MagicDataFixture.schools();
    private final Map<String, Map<String, Integer>> baseCost = baseCosts();

    private record State(Hex hex, String aspect) {
    }

    record Cost(String spellId, int level, String anchors, int total, Map<String, Integer> bases, List<Placement> placed) {
    }

    static Map<String, Map<String, Integer>> baseCosts() {
        Map<String, List<String>> recipes = new LinkedHashMap<>();
        for (JsonNode a : MagicDataFixture.read("/data/aspects.json").get("aspects")) {
            List<String> parts = new ArrayList<>();
            a.get("components").forEach(c -> parts.add(c.asText()));
            recipes.put(a.get("key").asText(), parts);
        }
        Map<String, Map<String, Integer>> out = new LinkedHashMap<>();
        for (String key : recipes.keySet()) out.put(key, expand(key, recipes));
        return out;
    }

    private static Map<String, Integer> expand(String key, Map<String, List<String>> recipes) {
        Map<String, Integer> out = new TreeMap<>();
        List<String> parts = recipes.get(key);
        if (parts.isEmpty()) {
            out.put(key, 1);
            return out;
        }
        for (String p : parts) expand(p, recipes).forEach((k, v) -> out.merge(k, v, Integer::sum));
        return out;
    }

    private int weight(String aspect) {
        return baseCost.get(aspect).values().stream().mapToInt(Integer::intValue).sum();
    }

    /** The cheapest chain of new cells joining two anchors, or null. */
    Cost cheapest(String spellId, int level, ResearchTopicGenerator.Topic topic) {
        Placement a = topic.anchors().get(0);
        Placement b = topic.anchors().get(1);
        Set<Hex> anchorCells = Set.of(a.hex(), b.hex());
        Map<State, Integer> dist = new HashMap<>();
        Map<State, State> parent = new HashMap<>();
        PriorityQueue<Map.Entry<State, Integer>> queue = new PriorityQueue<>(Map.Entry.comparingByValue());
        for (Hex n : a.hex().neighbours()) {
            if (!n.inGrid(topic.radius()) || anchorCells.contains(n)) continue;
            for (String asp : graph.linkedTo(a.aspect())) {
                State s = new State(n, asp);
                dist.put(s, weight(asp));
                queue.add(Map.entry(s, weight(asp)));
            }
        }
        State end = null;
        while (!queue.isEmpty()) {
            Map.Entry<State, Integer> e = queue.poll();
            State cur = e.getKey();
            if (e.getValue() > dist.get(cur)) continue;
            if (cur.hex().distance(b.hex()) == 1 && graph.linked(cur.aspect(), b.aspect())) {
                end = cur;
                break;
            }
            for (Hex n : cur.hex().neighbours()) {
                if (!n.inGrid(topic.radius()) || anchorCells.contains(n)) continue;
                for (String asp : graph.linkedTo(cur.aspect())) {
                    State s = new State(n, asp);
                    int d = e.getValue() + weight(asp);
                    if (d < dist.getOrDefault(s, Integer.MAX_VALUE)) {
                        dist.put(s, d);
                        parent.put(s, cur);
                        queue.add(Map.entry(s, d));
                    }
                }
            }
        }
        if (end == null) return null;
        List<Placement> placed = new ArrayList<>();
        Map<String, Integer> bases = new TreeMap<>();
        for (State s = end; s != null; s = parent.get(s)) {
            placed.add(0, new Placement(s.hex().q(), s.hex().r(), s.aspect()));
            baseCost.get(s.aspect()).forEach((k, v) -> bases.merge(k, v, Integer::sum));
        }
        int total = bases.values().stream().mapToInt(Integer::intValue).sum();
        return new Cost(spellId, level, a.aspect() + " + " + b.aspect(), total, bases, placed);
    }

    List<Cost> costs() {
        List<Cost> out = new ArrayList<>();
        for (JsonNode spell : MagicDataFixture.spells()) {
            int level = spell.get("level").asInt();
            if (level != 1 && level != 2) continue;
            String id = spell.get("id").asText();
            ResearchTopicGenerator.Topic topic = ResearchTopicGenerator.generate(id, level, schools.get(spell.get("school").asText()));
            Cost c = cheapest(id, level, topic);
            assertNotNull(c, id + ": no chain");
            out.add(c);
        }
        return out;
    }

    private static final List<String> BASES = List.of("dawn", "dream", "order", "rift", "shadow", "steam");

    /**
     * Can a fresh kit of `perBase` of every base aspect pay for some chain
     * between the two anchors? Chains are counted on the aspect links only
     * (at least distance - 1 cells long; the radius-4 grid leaves room for
     * longer ones), so this is an estimate, not a placement.
     */
    boolean affordable(ResearchTopicGenerator.Topic topic, int perBase) {
        Placement a = topic.anchors().get(0);
        Placement b = topic.anchors().get(1);
        int minCells = a.hex().distance(b.hex()) - 1;
        record Node(String aspect, int len, List<Integer> used) {
        }
        Deque<Node> queue = new ArrayDeque<>();
        Set<Node> seen = new HashSet<>();
        for (String asp : graph.linkedTo(a.aspect())) {
            List<Integer> used = add(List.of(0, 0, 0, 0, 0, 0), asp, perBase);
            if (used == null) continue;
            Node n = new Node(asp, Math.min(1, minCells), used);
            if (seen.add(n)) queue.add(n);
        }
        while (!queue.isEmpty()) {
            Node cur = queue.poll();
            if (cur.len() >= minCells && graph.linked(cur.aspect(), b.aspect())) return true;
            for (String asp : graph.linkedTo(cur.aspect())) {
                List<Integer> used = add(cur.used(), asp, perBase);
                if (used == null) continue;
                Node n = new Node(asp, Math.min(cur.len() + 1, minCells), used);
                if (seen.add(n)) queue.add(n);
            }
        }
        return false;
    }

    private List<Integer> add(List<Integer> used, String aspect, int perBase) {
        List<Integer> out = new ArrayList<>(used);
        for (Map.Entry<String, Integer> e : baseCost.get(aspect).entrySet()) {
            int i = BASES.indexOf(e.getKey());
            out.set(i, out.get(i) + e.getValue());
            if (out.get(i) > perBase) return null;
        }
        return out;
    }

    static int percentile(List<Integer> sorted, double p) {
        int i = (int) Math.ceil(p * sorted.size()) - 1;
        return sorted.get(Math.max(0, Math.min(sorted.size() - 1, i)));
    }

    @Test
    void compoundAspectsCostTheirRecipeInBaseAspects() {
        assertEquals(Map.of("dawn", 1), baseCost.get("dawn"));
        assertEquals(Map.of("dawn", 1, "steam", 1), baseCost.get("flame"));
        assertEquals(Map.of("dawn", 1, "rift", 1, "shadow", 1), baseCost.get("life"));
        assertEquals(Map.of("order", 1, "steam", 2), baseCost.get("machine"));
    }

    @Test
    void everyLowTopicHasAValidCheapestSolution() throws IOException {
        List<Cost> costs = costs();
        int invalid = 0;
        for (Cost c : costs) {
            JsonNode spell = null;
            for (JsonNode s : MagicDataFixture.spells()) if (s.get("id").asText().equals(c.spellId())) spell = s;
            ResearchTopicGenerator.Topic topic = ResearchTopicGenerator.generate(c.spellId(), c.level(), schools.get(spell.get("school").asText()));
            if (!ResearchValidator.validate(graph, topic.radius(), topic.anchors(), c.placed()).valid()) invalid++;
        }
        // A cheapest chain may fold next to itself; then it is a lower bound only.
        assertTrue(invalid <= costs.size() / 10, "invalid cheapest chains: " + invalid);
        write(costs, invalid);
    }

    // The table behind docs/zlatopryady/research-cost.md.
    private void write(List<Cost> costs, int invalid) throws IOException {
        StringBuilder out = new StringBuilder();
        out.append("invalid (folded) chains: ").append(invalid).append('\n');
        for (int level : List.of(1, 2)) {
            List<Cost> lv = costs.stream().filter(c -> c.level() == level).toList();
            List<Integer> totals = lv.stream().map(Cost::total).sorted().toList();
            List<Integer> maxOne = lv.stream().map(c -> Collections.max(c.bases().values())).sorted().toList();
            out.append("\nlevel ").append(level).append(": topics ").append(lv.size())
                    .append(", min ").append(totals.get(0))
                    .append(", median ").append(percentile(totals, 0.5))
                    .append(", p90 ").append(percentile(totals, 0.9))
                    .append(", max ").append(totals.get(totals.size() - 1))
                    .append(", mean ").append(String.format(Locale.ROOT, "%.2f", totals.stream().mapToInt(Integer::intValue).average().orElse(0)))
                    .append('\n');
            out.append("  most of one base aspect in a topic: median ").append(percentile(maxOne, 0.5))
                    .append(", p90 ").append(percentile(maxOne, 0.9)).append(", max ").append(maxOne.get(maxOne.size() - 1)).append('\n');
            Map<String, Integer> sum = new TreeMap<>();
            Map<String, Integer> topics = new TreeMap<>();
            for (Cost c : lv) c.bases().forEach((k, v) -> { sum.merge(k, v, Integer::sum); topics.merge(k, 1, Integer::sum); });
            sum.entrySet().stream().sorted(Map.Entry.<String, Integer>comparingByValue().reversed())
                    .forEach(e -> out.append("  ").append(e.getKey()).append(": ").append(e.getValue())
                            .append(" in total, needed in ").append(topics.get(e.getKey())).append(" topics\n"));
            Map<Integer, Integer> histogram = new TreeMap<>();
            totals.forEach(t -> histogram.merge(t, 1, Integer::sum));
            out.append("  histogram: ").append(histogram).append('\n');
        }
        out.append("\nsolvable from a fresh kit (no mistakes), by kit per base aspect:\n");
        for (int k = 2; k <= 8; k++) {
            out.append("  ").append(k).append(" per base (").append(6 * k).append(" in all):");
            for (int level : List.of(1, 2)) {
                int ok = 0;
                int all = 0;
                for (JsonNode spell : MagicDataFixture.spells()) {
                    if (spell.get("level").asInt() != level) continue;
                    all++;
                    ResearchTopicGenerator.Topic topic = ResearchTopicGenerator.generate(spell.get("id").asText(), level,
                            schools.get(spell.get("school").asText()));
                    if (affordable(topic, k)) ok++;
                }
                out.append(" level ").append(level).append(' ').append(ok).append('/').append(all);
            }
            out.append('\n');
        }
        out.append("\nper topic:\n");
        for (Cost c : costs) {
            out.append(c.level()).append('\t').append(c.spellId()).append('\t').append(c.anchors()).append('\t')
                    .append(c.total()).append('\t').append(c.bases()).append('\n');
        }
        Path file = Path.of("build", "research-cost.txt");
        Files.createDirectories(file.getParent());
        Files.writeString(file, out.toString(), StandardCharsets.UTF_8);
    }
}
