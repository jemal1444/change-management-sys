package com.bank.bitscom.change;
import org.springframework.data.jpa.repository.JpaRepository; import java.util.List; import java.util.UUID;
public interface ChangeApprovalRepository extends JpaRepository<ChangeApproval,UUID>{ List<ChangeApproval> findByChangeIdOrderByDecidedAtAsc(UUID id); }
