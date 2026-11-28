package com.bank.bitscom.change;
import jakarta.validation.Valid; import org.springframework.data.domain.*; import org.springframework.web.bind.annotation.*; import java.security.Principal; import java.time.OffsetDateTime; import java.util.*;
@RestController @RequestMapping("/api/v1/changes")
public class ChangeController {
 private final ChangeService service; public ChangeController(ChangeService s){service=s;}
 @PostMapping public ChangeDtos.View create(@Valid @RequestBody ChangeDtos.Create r,Principal p){return service.create(r,actor(p,r.requester()));}
 @GetMapping public Page<ChangeDtos.View> list(@RequestParam(defaultValue="") String q,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="20") int size){return service.list(q,PageRequest.of(Math.max(0,page),Math.min(100,Math.max(1,size)),Sort.by(Sort.Direction.DESC,"createdAt")));}
 @GetMapping("/{id}") public ChangeDtos.View get(@PathVariable UUID id){return service.get(id);}
 @PostMapping("/{id}/submit") public ChangeDtos.View submit(@PathVariable UUID id,Principal p,@RequestHeader(value="X-Actor",required=false) String actor){return service.submit(id,actor(p,actor));}
 @PostMapping("/{id}/assess") public ChangeDtos.View assess(@PathVariable UUID id,Principal p,@RequestHeader(value="X-Actor",required=false) String actor,@RequestBody Assessment a){return service.assess(id,actor(p,actor),a.riskScore(),a.securityImpact(),a.businessImpact());}
 @PostMapping("/{id}/decisions") public ChangeDtos.View decide(@PathVariable UUID id,Principal p,@RequestHeader(value="X-Actor",required=false) String actor,@Valid @RequestBody ChangeDtos.Decision d){return service.decide(id,actor(p,actor),d);}
 @PostMapping("/{id}/schedule") public ChangeDtos.View schedule(@PathVariable UUID id,Principal p,@RequestHeader(value="X-Actor",required=false) String actor,@RequestBody Window w){return service.schedule(id,actor(p,actor),w.start(),w.end());}
 @PostMapping("/{id}/start") public ChangeDtos.View start(@PathVariable UUID id,Principal p,@RequestHeader(value="X-Actor",required=false) String actor){return service.start(id,actor(p,actor));}
 @PostMapping("/{id}/implementation") public ChangeDtos.View complete(@PathVariable UUID id,Principal p,@RequestHeader(value="X-Actor",required=false) String actor,@RequestBody ChangeDtos.Execution r){return service.complete(id,actor(p,actor),r);}
 @PostMapping("/{id}/close") public ChangeDtos.View close(@PathVariable UUID id,Principal p,@RequestHeader(value="X-Actor",required=false) String actor,@RequestBody ChangeDtos.Execution r){return service.close(id,actor(p,actor),r);}
 @GetMapping("/{id}/history") public List<ChangeAuditEvent> history(@PathVariable UUID id){return service.history(id);}
 @GetMapping("/{id}/approvals") public List<ApprovalView> approvals(@PathVariable UUID id){return service.approvals(id).stream().map(a->new ApprovalView(a.getId(),a.getStage(),a.getApprover(),a.getDecision(),a.getComments(),a.getDecidedAt())).toList();}
 private String actor(Principal p,String header){if(p!=null)return p.getName();return header==null||header.isBlank()?"dev-user":header;}
 public record Assessment(Integer riskScore,String securityImpact,String businessImpact){} public record Window(OffsetDateTime start,OffsetDateTime end){} public record ApprovalView(UUID id,String stage,String approver,String decision,String comments,OffsetDateTime decidedAt){}
}
