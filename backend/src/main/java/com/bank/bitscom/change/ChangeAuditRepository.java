package com.bank.bitscom.change;
import org.springframework.data.jpa.repository.JpaRepository; import java.util.List; import java.util.UUID;
public interface ChangeAuditRepository extends JpaRepository<ChangeAuditEvent,UUID>{ List<ChangeAuditEvent> findByChangeIdOrderByOccurredAtAsc(UUID id); }
