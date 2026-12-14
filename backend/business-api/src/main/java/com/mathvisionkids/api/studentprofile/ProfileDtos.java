package com.mathvisionkids.api.studentprofile;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.core.JsonToken;
import com.fasterxml.jackson.databind.DeserializationContext;
import com.fasterxml.jackson.databind.JsonDeserializer;
import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import jakarta.validation.constraints.*;
import java.io.IOException;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

final class ProfileDtos {
    record Edit(String displayName, @Size(max = 16) String avatar,
                Boolean leaderboardVisible, @Size(max = 32) String selectedTitle, Boolean removePhoto,
                Boolean leaderboardNameHidden, Boolean leaderboardPhotoVisible,
                @JsonDeserialize(using = PrivacyRevisionDeserializer.class) UUID privacyRevision,
                Boolean useDefaultAvatar, Boolean leaderboardShareAllGrades) {
        Edit(String displayName, String avatar, Boolean leaderboardVisible, String selectedTitle,
             Boolean removePhoto, Boolean leaderboardNameHidden, Boolean leaderboardPhotoVisible, UUID privacyRevision,
             Boolean useDefaultAvatar) {
            this(displayName, avatar, leaderboardVisible, selectedTitle, removePhoto, leaderboardNameHidden,
                    leaderboardPhotoVisible, privacyRevision, useDefaultAvatar, null);
        }
        Edit(String displayName, String avatar, Boolean leaderboardVisible, String selectedTitle,
             Boolean removePhoto, Boolean leaderboardNameHidden, Boolean leaderboardPhotoVisible, UUID privacyRevision) {
            this(displayName, avatar, leaderboardVisible, selectedTitle, removePhoto, leaderboardNameHidden,
                    leaderboardPhotoVisible, privacyRevision, null);
        }
        Edit(String displayName, String avatar, Boolean leaderboardVisible, String selectedTitle,
             Boolean removePhoto, Boolean leaderboardNameHidden, Boolean leaderboardPhotoVisible) {
            this(displayName, avatar, leaderboardVisible, selectedTitle, removePhoto, leaderboardNameHidden, leaderboardPhotoVisible, null);
        }
        Edit(String displayName, String avatar, Boolean leaderboardVisible, String selectedTitle) {
            this(displayName, avatar, leaderboardVisible, selectedTitle, false, null, null);
        }
        Edit(String displayName, String avatar, Boolean leaderboardVisible, String selectedTitle, Boolean removePhoto) {
            this(displayName, avatar, leaderboardVisible, selectedTitle, removePhoto, null, null);
        }
        Edit(String displayName, String avatar, Boolean leaderboardVisible, String selectedTitle,
             Boolean removePhoto, Boolean leaderboardNameHidden) {
            this(displayName, avatar, leaderboardVisible, selectedTitle, removePhoto, leaderboardNameHidden, null);
        }
    }
    static final class PrivacyRevisionDeserializer extends JsonDeserializer<UUID> {
        @Override
        public UUID deserialize(JsonParser parser, DeserializationContext context) throws IOException {
            if (parser.hasToken(JsonToken.VALUE_STRING)) {
                String value = parser.getText();
                try {
                    UUID revision = UUID.fromString(value);
                    if (revision.toString().equalsIgnoreCase(value)) return revision;
                } catch (IllegalArgumentException ignored) {
                    // Reject malformed values before legacy processing can interpret them as omitted.
                }
            }
            return context.reportInputMismatch(UUID.class, "privacyRevision must be a UUID");
        }
    }
    record PasswordChange(@NotBlank @Size(max = 200) String currentPassword,
                          @NotBlank @Size(min = 8, max = 72) String newPassword) {}
    record Classroom(UUID id, String name) {}
    record Title(String id, String name, String rarity, String description, long progress, long goal, boolean unlocked) {}
    record Activity(String source, Instant completedAt, int stars) {}
    record ActivityPage(List<Activity> entries, long page, long totalPages) {}
    record Stats(long lessons, long quizzes, long games, long days, long week, long month, long today, long streak) {}
    record Profile(String displayName, Integer gradeLevel, Instant joinedAt, List<Classroom> classrooms, String avatar,
                   boolean leaderboardVisible, String publicAlias, String selectedTitle, long stars, StudentRank.Rank rank,
                   String highestRank, Long position, Stats stats, List<Title> titles, List<Activity> history,
                   String avatarPhoto, boolean passwordLoginAvailable, boolean leaderboardNameHidden, boolean googleLinked,
                   boolean leaderboardPhotoVisible, UUID privacyRevision, boolean useDefaultAvatar,
                   boolean hasSavedAvatarPhoto, boolean leaderboardShareAllGrades) {}
    record Entry(long position, String alias, String avatar, long stars, StudentRank.Rank rank, boolean self,
                 @JsonInclude(JsonInclude.Include.NON_NULL) String avatarPhoto) {}
    record Leaderboard(List<Entry> entries, Long ownPosition, Integer gradeLevel, Long page, Long totalPages,
                       @JsonInclude(JsonInclude.Include.NON_NULL) Entry ownEntry) {
        Leaderboard(List<Entry> entries, Long ownPosition, Integer gradeLevel) {
            this(entries, ownPosition, gradeLevel, null, null, null);
        }
    }
    record GameAnswer(@NotNull @Min(0) @Max(4) Integer question, @NotNull @Min(-10000) @Max(10000) Integer answer) {}
    enum GameMode { ARITHMETIC_QUEST, RACE_TO_FINISH, TERRAIN_RACING, ENERGY_DEFENSE, PLANET_RESCUE, BLOCK_ISLAND }
    enum GameRewardStatus { AWARDED, REPEAT, DAILY_LIMIT, GAME_LIMIT, UNAVAILABLE }
    record Game(UUID id, int question, String prompt, int correct, int length, boolean completed, int stars,
                GameRewardStatus rewardStatus) {}

    private ProfileDtos() {}
}
