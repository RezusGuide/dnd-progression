package com.backend.entity;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

@Entity
@Table(name = "campaigns")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Campaign {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String name;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(name = "created_at")
    private LocalDateTime createdAt;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "owner_id", nullable = false)
    @ToString.Exclude
    @EqualsAndHashCode.Exclude
    private User owner;

    // ── Character creation rules (stage 13) ──
    // Columns were added to a live table: the column defaults fill the
    // existing campaigns, the @Builder.Default ones fill new campaigns.

    // Every ability starts at this value before points are spent.
    @Builder.Default
    @Column(name = "ability_base", columnDefinition = "integer default 8")
    private Integer abilityBase = 8;

    @Builder.Default
    @Column(name = "ability_point_pool", columnDefinition = "integer default 20")
    private Integer abilityPointPool = 20;

    // Highest score that can be bought with points.
    @Builder.Default
    @Column(name = "ability_max_bought", columnDefinition = "integer default 15")
    private Integer abilityMaxBought = 15;

    // Highest starting score with racial bonuses; null = no limit.
    @Builder.Default
    @Column(name = "ability_max_final", columnDefinition = "integer default 15")
    private Integer abilityMaxFinal = 15;

    // Comma-separated POINT_BUY / STANDARD_ARRAY / ROLL.
    @JsonIgnore
    @Builder.Default
    @Column(name = "ability_methods", columnDefinition = "varchar(64) default 'POINT_BUY'")
    private String abilityMethodsCsv = "POINT_BUY";

    @Builder.Default
    @Column(name = "racial_bonuses", columnDefinition = "boolean default true")
    private Boolean racialBonuses = true;

    public List<String> getAbilityMethods() {
        if (abilityMethodsCsv == null || abilityMethodsCsv.isBlank()) return new ArrayList<>(List.of("POINT_BUY"));
        return new ArrayList<>(Arrays.stream(abilityMethodsCsv.split(",")).map(String::strip).filter(s -> !s.isEmpty()).toList());
    }

    public void setAbilityMethods(List<String> methods) {
        abilityMethodsCsv = methods == null ? null : String.join(",", methods);
    }

    @JsonIgnore
    @OneToMany(mappedBy = "campaign", fetch = FetchType.LAZY)
    @ToString.Exclude
    @EqualsAndHashCode.Exclude
    private List<Character> characters;

    @PrePersist
    protected void onCreate() {
        createdAt = LocalDateTime.now();
    }
}