package com.bank.bitscom.change;
import jakarta.persistence.*; import java.time.OffsetDateTime; import java.util.UUID;
@Entity @Table(name="change_approvals")
public class ChangeApproval {
 @Id @GeneratedValue(strategy=GenerationType.UUID) private UUID id;
 @ManyToOne(optional=false,fetch=FetchType.LAZY) @JoinColumn(name="change_id") private ChangeRequest change;
 @Column(nullable=false,length=40) private String stage;
 @Column(nullable=false,length=160) private String approver;
 @Column(nullable=false,length=24) private String decision;
 @Column(columnDefinition="text") private String comments;
 @Column(name="decided_at",nullable=false) private OffsetDateTime decidedAt=OffsetDateTime.now();
 protected ChangeApproval(){} public ChangeApproval(ChangeRequest c,String s,String a,String d,String m){change=c;stage=s;approver=a;decision=d;comments=m;}
 public UUID getId(){return id;} public String getStage(){return stage;} public String getApprover(){return approver;} public String getDecision(){return decision;} public String getComments(){return comments;} public OffsetDateTime getDecidedAt(){return decidedAt;}
}
