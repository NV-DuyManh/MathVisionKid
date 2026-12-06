package com.mathvisionkids.api.user;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface UserRepository extends JpaRepository<User, UUID>, JpaSpecificationExecutor<User> {
    @org.springframework.data.jpa.repository.Query(value="select 1 from users where id = :id for update", nativeQuery=true)
    Optional<Integer> lockSessions(@org.springframework.data.repository.query.Param("id") UUID id);
    // Lock only the root row: JOINED inheritance can add nullable outer joins,
    // which PostgreSQL cannot lock with an unqualified FOR UPDATE.
    @org.springframework.data.jpa.repository.Query(value="select 1 from users where email = :email for update", nativeQuery=true)
    Optional<Integer> lockPasswordResetUser(@org.springframework.data.repository.query.Param("email") String email);
    Optional<User> findByEmail(String email);
    Optional<User> findByGoogleSubject(String googleSubject);
    Optional<User> findByFacebookSubject(String facebookSubject);
    boolean existsByEmail(String email);

    @Query("""
            select account.role as role,
                   count(account.id) as total,
                   sum(case when account.active = true then 1 else 0 end) as active
            from User account
            where account.role in :roles
            group by account.role
            """)
    List<RoleAccountCounts> countAccountStatusesByRole(@Param("roles") Collection<String> roles);

    interface RoleAccountCounts {
        String getRole();
        long getTotal();
        long getActive();
    }
}
