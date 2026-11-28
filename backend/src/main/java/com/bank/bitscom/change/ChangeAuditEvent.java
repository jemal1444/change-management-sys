package com.bank.bitscom.change;
import jakarta.persistence.*; import java.time.OffsetDateTime; import java.util.UUID;
@Entity @Table(name="change_audit_events",indexes=@Index(name="ix_change_audit_change",columnList="change_id,occurred_at"))
public class ChangeAuditEvent {
 @Id @GeneratedValue(strategy=GenerationType.UUID) private UUID id;
 @Column(name="change_id",nullable=false) private UUID changeId;
 @Column(nullable=false,length=160) private String actor;
 @Column(nullable=false,length=60) private String action;
 @Column(columnDefinition="text") private String details;
 @Column(name="occurred_at",nullable=false) private OffsetDateTime occurredAt=OffsetDateTime.now();
 protected ChangeAuditEvent(){} public ChangeAuditEvent(UUID id,String actor,String action,String details){changeId=id;this.actor=actor;this.action=action;this.details=details;}
 public UUID getId(){return id;} public UUID getChangeId(){return changeId;} public String getActor(){return actor;} public String getAction(){return action;} public String getDetails(){return details;} public OffsetDateTime getOccurredAt(){return occurredAt;}
}
