package com.bank.bitscom.change;

import jakarta.persistence.*;
import java.time.OffsetDateTime;
import java.util.UUID;

@Entity @Table(name="change_requests", indexes={@Index(name="ix_change_status",columnList="status"),@Index(name="ix_change_service",columnList="business_service"),@Index(name="ix_change_window",columnList="planned_start")})
public class ChangeRequest {
 @Id @GeneratedValue(strategy=GenerationType.UUID) private UUID id;
 @Column(name="change_key",nullable=false,unique=true,length=32) private String changeKey;
 @Column(nullable=false,length=200) private String title;
 @Column(nullable=false,columnDefinition="text") private String description;
 @Enumerated(EnumType.STRING) @Column(name="change_type",nullable=false,length=32) private ChangeType changeType;
 @Enumerated(EnumType.STRING) @Column(nullable=false,length=32) private ChangeStatus status=ChangeStatus.DRAFT;
 @Column(nullable=false,length=20) private String priority="MEDIUM";
 @Column(name="business_service",length=160) private String businessService;
 @Column(name="affected_system",length=160) private String affectedSystem;
 @Column(name="affected_assets",columnDefinition="text") private String affectedAssets;
 @Column(name="requester",nullable=false,length=160) private String requester;
 @Column(name="implementer",length=160) private String implementer;
 @Column(name="business_owner",length=160) private String businessOwner;
 @Column(name="technical_owner",length=160) private String technicalOwner;
 @Column(name="business_justification",columnDefinition="text") private String businessJustification;
 @Column(name="implementation_plan",columnDefinition="text") private String implementationPlan;
 @Column(name="test_plan",columnDefinition="text") private String testPlan;
 @Column(name="test_evidence_ref",length=500) private String testEvidenceRef;
 @Column(name="rollback_plan",columnDefinition="text") private String rollbackPlan;
 @Column(name="backup_verified",nullable=false) private boolean backupVerified=false;
 @Column(name="security_impact",columnDefinition="text") private String securityImpact;
 @Column(name="business_impact",columnDefinition="text") private String businessImpact;
 @Column(name="risk_score") private Integer riskScore;
 @Column(name="planned_start") private OffsetDateTime plannedStart;
 @Column(name="planned_end") private OffsetDateTime plannedEnd;
 @Column(name="actual_start") private OffsetDateTime actualStart;
 @Column(name="actual_end") private OffsetDateTime actualEnd;
 @Column(name="implementation_result",columnDefinition="text") private String implementationResult;
 @Column(name="post_review",columnDefinition="text") private String postReview;
 @Column(name="created_at",nullable=false) private OffsetDateTime createdAt=OffsetDateTime.now();
 @Column(name="updated_at",nullable=false) private OffsetDateTime updatedAt=OffsetDateTime.now();
 @Version private long version;
 @PreUpdate void touch(){updatedAt=OffsetDateTime.now();}
 public UUID getId(){return id;} public String getChangeKey(){return changeKey;} public void setChangeKey(String v){changeKey=v;}
 public String getTitle(){return title;} public void setTitle(String v){title=v;} public String getDescription(){return description;} public void setDescription(String v){description=v;}
 public ChangeType getChangeType(){return changeType;} public void setChangeType(ChangeType v){changeType=v;} public ChangeStatus getStatus(){return status;} public void setStatus(ChangeStatus v){status=v;}
 public String getPriority(){return priority;} public void setPriority(String v){priority=v;} public String getBusinessService(){return businessService;} public void setBusinessService(String v){businessService=v;}
 public String getAffectedSystem(){return affectedSystem;} public void setAffectedSystem(String v){affectedSystem=v;} public String getAffectedAssets(){return affectedAssets;} public void setAffectedAssets(String v){affectedAssets=v;}
 public String getRequester(){return requester;} public void setRequester(String v){requester=v;} public String getImplementer(){return implementer;} public void setImplementer(String v){implementer=v;}
 public String getBusinessOwner(){return businessOwner;} public void setBusinessOwner(String v){businessOwner=v;} public String getTechnicalOwner(){return technicalOwner;} public void setTechnicalOwner(String v){technicalOwner=v;}
 public String getBusinessJustification(){return businessJustification;} public void setBusinessJustification(String v){businessJustification=v;} public String getImplementationPlan(){return implementationPlan;} public void setImplementationPlan(String v){implementationPlan=v;}
 public String getTestPlan(){return testPlan;} public void setTestPlan(String v){testPlan=v;} public String getTestEvidenceRef(){return testEvidenceRef;} public void setTestEvidenceRef(String v){testEvidenceRef=v;}
 public String getRollbackPlan(){return rollbackPlan;} public void setRollbackPlan(String v){rollbackPlan=v;} public boolean isBackupVerified(){return backupVerified;} public void setBackupVerified(boolean v){backupVerified=v;}
 public String getSecurityImpact(){return securityImpact;} public void setSecurityImpact(String v){securityImpact=v;} public String getBusinessImpact(){return businessImpact;} public void setBusinessImpact(String v){businessImpact=v;}
 public Integer getRiskScore(){return riskScore;} public void setRiskScore(Integer v){riskScore=v;} public OffsetDateTime getPlannedStart(){return plannedStart;} public void setPlannedStart(OffsetDateTime v){plannedStart=v;}
 public OffsetDateTime getPlannedEnd(){return plannedEnd;} public void setPlannedEnd(OffsetDateTime v){plannedEnd=v;} public OffsetDateTime getActualStart(){return actualStart;} public void setActualStart(OffsetDateTime v){actualStart=v;}
 public OffsetDateTime getActualEnd(){return actualEnd;} public void setActualEnd(OffsetDateTime v){actualEnd=v;} public String getImplementationResult(){return implementationResult;} public void setImplementationResult(String v){implementationResult=v;}
 public String getPostReview(){return postReview;} public void setPostReview(String v){postReview=v;} public OffsetDateTime getCreatedAt(){return createdAt;} public OffsetDateTime getUpdatedAt(){return updatedAt;}
}
