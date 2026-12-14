package com.mathvisionkids.api.studentprofile;

import static com.mathvisionkids.api.studentprofile.ProfileDtos.*;

final class RankScheme {
    private RankScheme() {}

    static boolean modern(String client) { return "student-rank-v2".equals(client); }

    private static StudentRank.Rank legacy(long stars, StudentRank.Rank rank) {
        // The two schemes have the same 162-star global Top 200 eligibility.
        return LegacyStudentRank.at(stars, "Huyền Thoại".equals(rank.name()) ? 200L : null);
    }

    static Profile profile(Profile p, String client) {
        if (modern(client)) return p;
        var rank = legacy(p.stars(), p.rank());
        return new Profile(p.displayName(), p.gradeLevel(), p.joinedAt(), p.classrooms(), p.avatar(),
                p.leaderboardVisible(), p.publicAlias(), p.selectedTitle(), p.stars(), rank,
                "Huyền Thoại".equals(p.highestRank()) ? "Thách Đấu" : rank.name(), p.position(), p.stats(),
                p.titles(), p.history(), p.avatarPhoto(), p.passwordLoginAvailable(), p.leaderboardNameHidden(), p.googleLinked(),
                p.leaderboardPhotoVisible(), p.privacyRevision(), p.useDefaultAvatar(), p.hasSavedAvatarPhoto(),
                p.leaderboardShareAllGrades());
    }

    static Leaderboard board(Leaderboard board, String client) {
        if (modern(client)) return board;
        return new Leaderboard(board.entries().stream().map(RankScheme::legacyEntry).toList(),
                board.ownPosition(), board.gradeLevel(), board.page(), board.totalPages(),
                board.ownEntry() == null ? null : legacyEntry(board.ownEntry()));
    }

    private static Entry legacyEntry(Entry entry) {
        return new Entry(entry.position(), entry.alias(), entry.avatar(), entry.stars(),
                legacy(entry.stars(), entry.rank()), entry.self(), entry.avatarPhoto());
    }
}
