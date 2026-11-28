package com.bank.bitscom.records;

import java.time.OffsetDateTime;

public record RecordResponse(Long id, String recordKey, RecordType type, String title, String description,
    RecordStatus status, String priority, String service, String affectedAsset, String owner,
    String requester, OffsetDateTime dueDate, OffsetDateTime createdAt, OffsetDateTime updatedAt, Long version) {
    static RecordResponse from(RecordEntity e) { return new RecordResponse(e.getId(),e.getRecordKey(),e.getType(),e.getTitle(),e.getDescription(),e.getStatus(),e.getPriority(),e.getService(),e.getAffectedAsset(),e.getOwner(),e.getRequester(),e.getDueDate(),e.getCreatedAt(),e.getUpdatedAt(),e.getVersion()); }
}
