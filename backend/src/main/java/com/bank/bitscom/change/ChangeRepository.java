package com.bank.bitscom.change;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import java.util.UUID;
public interface ChangeRepository extends JpaRepository<ChangeRequest,UUID>{ Page<ChangeRequest> findByTitleContainingIgnoreCaseOrChangeKeyContainingIgnoreCase(String title,String key,Pageable pageable); }
