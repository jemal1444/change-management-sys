package com.bank.bitscom.records;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.OffsetDateTime;

public record RecordRequest(@NotNull RecordType type, @NotBlank @Size(max=240) String title,
    @Size(max=10000) String description, RecordStatus status, @Size(max=20) String priority,
    @Size(max=120) String service, @Size(max=120) String affectedAsset,
    @Size(max=120) String owner, @Size(max=120) String requester, OffsetDateTime dueDate) {}
