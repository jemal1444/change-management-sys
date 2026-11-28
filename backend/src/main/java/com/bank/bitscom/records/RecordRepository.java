package com.bank.bitscom.records;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface RecordRepository extends JpaRepository<RecordEntity,Long>, JpaSpecificationExecutor<RecordEntity> {}
