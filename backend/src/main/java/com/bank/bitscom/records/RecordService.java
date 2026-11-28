package com.bank.bitscom.records;

import org.springframework.data.domain.*;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class RecordService {
    private final RecordRepository repository;
    public RecordService(RecordRepository repository){this.repository=repository;}

    @Transactional(readOnly=true)
    public Page<RecordResponse> search(RecordType type, String search, Pageable pageable) {
        Specification<RecordEntity> spec=(root,q,cb)->cb.conjunction();
        if(type!=null) spec=spec.and((root,q,cb)->cb.equal(root.get("type"),type));
        if(search!=null && !search.isBlank()) {
            String like="%"+search.toLowerCase().replace("%","\\%").replace("_","\\_")+"%";
            spec=spec.and((root,q,cb)->cb.or(cb.like(cb.lower(root.get("title")),like),cb.like(cb.lower(root.get("recordKey")),like),cb.like(cb.lower(root.get("service")),like),cb.like(cb.lower(root.get("affectedAsset")),like)));
        }
        return repository.findAll(spec,pageable).map(RecordResponse::from);
    }
    @Transactional
    public RecordResponse create(RecordRequest r){RecordEntity e=new RecordEntity(); apply(e,r); return RecordResponse.from(repository.save(e));}
    @Transactional(readOnly=true)
    public RecordResponse get(Long id){return RecordResponse.from(repository.findById(id).orElseThrow(()->new RecordNotFoundException(id)));}
    @Transactional
    public RecordResponse update(Long id,RecordRequest r){RecordEntity e=repository.findById(id).orElseThrow(()->new RecordNotFoundException(id)); apply(e,r); return RecordResponse.from(repository.save(e));}
    @Transactional
    public void close(Long id){RecordEntity e=repository.findById(id).orElseThrow(()->new RecordNotFoundException(id)); e.setStatus(RecordStatus.CLOSED); repository.save(e);}
    private void apply(RecordEntity e,RecordRequest r){e.setType(r.type());e.setTitle(r.title().trim());e.setDescription(r.description());e.setStatus(r.status()==null?RecordStatus.NEW:r.status());e.setPriority(r.priority()==null?"MEDIUM":r.priority());e.setService(r.service());e.setAffectedAsset(r.affectedAsset());e.setOwner(r.owner());e.setRequester(r.requester());e.setDueDate(r.dueDate());}
}
