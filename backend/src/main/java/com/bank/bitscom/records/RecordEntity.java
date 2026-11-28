package com.bank.bitscom.records;

import jakarta.persistence.*;
import java.time.OffsetDateTime;

@Entity
@Table(name="work_records", indexes={@Index(name="idx_records_type_status", columnList="record_type,status"), @Index(name="idx_records_created", columnList="created_at")})
public class RecordEntity {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
    @Column(name="record_key", nullable=false, unique=true, length=32) private String recordKey;
    @Enumerated(EnumType.STRING) @Column(name="record_type", nullable=false, length=20) private RecordType type;
    @Column(nullable=false, length=240) private String title;
    @Column(columnDefinition="text") private String description;
    @Enumerated(EnumType.STRING) @Column(nullable=false, length=30) private RecordStatus status=RecordStatus.NEW;
    @Column(nullable=false, length=20) private String priority="MEDIUM";
    @Column(length=120) private String service;
    @Column(length=120) private String affectedAsset;
    @Column(length=120) private String owner;
    @Column(length=120) private String requester;
    @Column(name="due_date") private OffsetDateTime dueDate;
    @Column(name="created_at", nullable=false) private OffsetDateTime createdAt;
    @Column(name="updated_at", nullable=false) private OffsetDateTime updatedAt;
    @Version private Long version;

    @PrePersist void onCreate(){ createdAt=OffsetDateTime.now(); updatedAt=createdAt; if(recordKey==null) recordKey=type.name().substring(0,3)+"-"+System.currentTimeMillis(); }
    @PreUpdate void onUpdate(){ updatedAt=OffsetDateTime.now(); }
    public Long getId(){return id;} public String getRecordKey(){return recordKey;} public void setRecordKey(String v){recordKey=v;}
    public RecordType getType(){return type;} public void setType(RecordType v){type=v;}
    public String getTitle(){return title;} public void setTitle(String v){title=v;}
    public String getDescription(){return description;} public void setDescription(String v){description=v;}
    public RecordStatus getStatus(){return status;} public void setStatus(RecordStatus v){status=v;}
    public String getPriority(){return priority;} public void setPriority(String v){priority=v;}
    public String getService(){return service;} public void setService(String v){service=v;}
    public String getAffectedAsset(){return affectedAsset;} public void setAffectedAsset(String v){affectedAsset=v;}
    public String getOwner(){return owner;} public void setOwner(String v){owner=v;}
    public String getRequester(){return requester;} public void setRequester(String v){requester=v;}
    public OffsetDateTime getDueDate(){return dueDate;} public void setDueDate(OffsetDateTime v){dueDate=v;}
    public OffsetDateTime getCreatedAt(){return createdAt;} public OffsetDateTime getUpdatedAt(){return updatedAt;} public Long getVersion(){return version;}
}
